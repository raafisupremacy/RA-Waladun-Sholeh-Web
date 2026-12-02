<?php

namespace App\Services;

use App\Models\AnecdotalNote;
use App\Models\AuditLog;
use App\Models\Student;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Throwable;

class AnecdotalNoteService
{
    public function create(array $data, User $teacher, ?UploadedFile $photo = null): AnecdotalNote
    {
        abort_unless($teacher->teacher, 403);
        abort_unless(Student::whereKey($data['student_id'])->where('status', 'aktif')->whereHas('enrollments', function ($query) use ($teacher) {
            $query->where('status', 'aktif')
                ->whereHas('classroom', fn ($classroom) => $classroom->where(fn ($cq) => $cq->where('homeroom_teacher_id', $teacher->teacher->id)->orWhereHas('teachers', fn ($t) => $t->where('teachers.id', $teacher->teacher->id))))
                ->whereHas('academicYear', fn ($year) => $year->where('is_active', true));
        })->exists(), 403);

        $path = null;
        try {
            return DB::transaction(function () use ($data, $teacher, $photo, &$path) {
                $path = $photo?->store('anecdotes', 'private');
                $note = AnecdotalNote::create($data + ['teacher_id' => $teacher->teacher->id, 'photo_path' => $path]);
                AuditLog::create(['user_id' => $teacher->id, 'action' => 'anecdotal_note_created', 'entity_type' => 'AnecdotalNote', 'entity_id' => $note->id]);

                return $note;
            });
        } catch (Throwable $exception) {
            if ($path) {
                try {
                    Storage::disk('private')->delete($path);
                } catch (Throwable) {
                    // Preserve original failure.
                }
            }

            throw $exception;
        }
    }

    public function update(AnecdotalNote $note, array $data, User $teacher, ?UploadedFile $photo = null): AnecdotalNote
    {
        abort_unless($teacher->teacher && $note->teacher_id === $teacher->teacher->id, 403);
        abort_unless(Student::whereKey($note->student_id)->where('status', 'aktif')->whereHas('enrollments', function ($query) use ($teacher) {
            $query->where('status', 'aktif')
                ->whereHas('classroom', fn ($classroom) => $classroom->where(fn ($cq) => $cq->where('homeroom_teacher_id', $teacher->teacher->id)->orWhereHas('teachers', fn ($t) => $t->where('teachers.id', $teacher->teacher->id))))
                ->whereHas('academicYear', fn ($year) => $year->where('is_active', true));
        })->exists(), 403);

        $oldPhotoPath = $note->photo_path;
        $newPath = null;
        try {
            return DB::transaction(function () use ($note, $data, $teacher, $photo, $oldPhotoPath, &$newPath) {
                if ($photo) {
                    $newPath = $photo->store('anecdotes', 'private');
                    $data['photo_path'] = $newPath;
                }

                $old = $note->getAttributes();
                $note->update($data);
                AuditLog::create(['user_id' => $teacher->id, 'action' => 'anecdotal_note_updated', 'entity_type' => 'AnecdotalNote', 'entity_id' => $note->id, 'old_values' => $old, 'new_values' => $note->fresh()->getAttributes()]);

                if ($photo && $oldPhotoPath && $oldPhotoPath !== $note->photo_path) {
                    DB::afterCommit(fn () => Storage::disk('private')->delete($oldPhotoPath));
                }

                return $note->fresh();
            });
        } catch (Throwable $exception) {
            if ($newPath) {
                try {
                    Storage::disk('private')->delete($newPath);
                } catch (Throwable) {
                    // Preserve original failure.
                }
            }

            throw $exception;
        }
    }
}
