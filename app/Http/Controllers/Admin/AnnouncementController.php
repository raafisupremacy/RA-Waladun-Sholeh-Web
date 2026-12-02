<?php

namespace App\Http\Controllers\Admin;

use App\Enums\AnnouncementStatus;
use App\Http\Controllers\Controller;
use App\Models\AcademicYear;
use App\Models\Announcement;
use App\Models\Classroom;
use App\Services\AnnouncementService;
use Illuminate\Http\Request;
use Inertia\Inertia;

class AnnouncementController extends Controller
{
    public function index(Request $request)
    {
        $query = Announcement::with('classroom')->latest();
        if ($request->filled('status') && in_array($request->status, ['draf', 'terbit'], true)) {
            $query->where('status', $request->status);
        }
        if ($request->filled('search')) {
            $search = addcslashes($request->string('search')->trim()->value(), '%_\\');
            $query->where(fn ($q) => $q->where('title', 'like', "%{$search}%")->orWhere('body', 'like', "%{$search}%"));
        }

        $allCount = Announcement::count();
        $publishedCount = Announcement::where('status', 'terbit')->count();
        $draftCount = Announcement::where('status', 'draf')->count();

        return Inertia::render('Admin/Announcements/Index', [
            'announcements' => $query->paginate(12)->withQueryString()->through(fn (Announcement $item) => $this->present($item)),
            'filters' => $request->only('status', 'search'),
            'counts' => [
                'all' => $allCount,
                'terbit' => $publishedCount,
                'draf' => $draftCount,
            ],
        ]);
    }

    public function create()
    {
        return $this->form();
    }

    public function edit(Announcement $announcement)
    {
        return $this->form($announcement);
    }

    public function store(Request $request, AnnouncementService $service)
    {
        $service->save($this->validated($request), $request->user());

        return redirect()->route('admin.announcements')->with('success', 'Pengumuman berhasil disimpan.');
    }

    public function update(Request $request, Announcement $announcement, AnnouncementService $service)
    {
        $service->save($this->validated($request), $request->user(), $announcement);

        return redirect()->route('admin.announcements')->with('success', 'Pengumuman berhasil diperbarui.');
    }

    public function destroy(Request $request, Announcement $announcement, AnnouncementService $service)
    {
        $service->delete($announcement, $request->user());

        return back()->with('success', 'Pengumuman berhasil dihapus.');
    }

    private function form(?Announcement $announcement = null)
    {
        $yearId = AcademicYear::where('is_active', true)->value('id');

        return Inertia::render('Admin/Announcements/Form', [
            'announcement' => $announcement ? $this->present($announcement) : null,
            'classrooms' => Classroom::when($yearId, fn ($q) => $q->where('academic_year_id', $yearId))->orderBy('name')->get(['id', 'name', 'level'])->map(fn ($c) => ['id' => $c->id, 'name' => $c->display_name, 'level' => $c->level?->value]),
        ]);
    }

    private function validated(Request $request): array
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:160'],
            'body' => ['required', 'string', 'max:10000'],
            'target' => ['required', 'in:all,level,classroom'],
            'target_level' => ['required_if:target,level', 'nullable', 'in:A,B'],
            'classroom_id' => ['required_if:target,classroom', 'nullable', 'integer', 'exists:classrooms,id'],
            'is_pinned' => ['nullable', 'boolean'],
            'status' => ['required', 'in:draf,terbit'],
            'expires_at' => ['nullable', 'date'],
        ]);
        $data['classroom_id'] = $data['target'] === 'classroom' ? ($data['classroom_id'] ?? null) : null;
        $data['target_level'] = $data['target'] === 'level' ? ($data['target_level'] ?? null) : null;
        unset($data['target']);

        return $data;
    }

    private function present(Announcement $announcement): array
    {
        return [
            'id' => $announcement->id,
            'title' => $announcement->title,
            'body' => $announcement->body,
            'status' => $announcement->status instanceof AnnouncementStatus ? $announcement->status->value : $announcement->status,
            'is_pinned' => (bool) $announcement->is_pinned,
            'classroom_id' => $announcement->classroom_id,
            'target_level' => $announcement->target_level,
            'classroom_name' => $announcement->classroom?->display_name,
            'published_at' => $announcement->published_at?->toDateString(),
            'expires_at' => $announcement->expires_at?->toDateTimeString(),
        ];
    }
}
