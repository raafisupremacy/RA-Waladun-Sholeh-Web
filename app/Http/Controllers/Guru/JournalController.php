<?php

namespace App\Http\Controllers\Guru;

use App\Enums\JournalStatus;
use App\Http\Controllers\Controller;
use App\Models\Classroom;
use App\Models\DailyJournal;
use App\Models\Student;
use App\Services\JournalService;
use App\Services\SchoolCalendarService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;

class JournalController extends Controller
{
    public function index(Request $request)
    {
        $teacher = auth()->user()->teacher;
        $classroom = $teacher
            ? Classroom::where(fn ($q) => $q->where('homeroom_teacher_id', $teacher->id)->orWhereHas('teachers', fn ($t) => $t->where('teachers.id', $teacher->id)))
                ->whereHas('academicYear', fn ($q) => $q->where('is_active', true))
                ->first()
            : null;

        $activeStudentsQuery = Student::visibleTo(auth()->user());
        if ($classroom) {
            $activeStudentsQuery->whereHas('enrollments', fn ($q) => $q->where('classroom_id', $classroom->id)
                ->where('status', 'aktif')
                ->whereHas('academicYear', fn ($y) => $y->where('is_active', true)));
        }
        $totalStudents = (clone $activeStudentsQuery)->count();
        $visibleStudentIds = $activeStudentsQuery->pluck('students.id');
        $filledToday = DailyJournal::whereIn('student_id', $visibleStudentIds)
            ->whereDate('journal_date', today('Asia/Jakarta'))
            ->where('status', JournalStatus::Final)
            ->count();

        $filledTodayStudentIds = DailyJournal::whereIn('student_id', $visibleStudentIds)
            ->whereDate('journal_date', today('Asia/Jakarta'))
            ->where('status', JournalStatus::Final)
            ->pluck('student_id');

        $firstUnfilledStudent = (clone $activeStudentsQuery)
            ->whereNotIn('students.id', $filledTodayStudentIds)
            ->first();

        $query = DailyJournal::with('student')
            ->whereIn('student_id', $visibleStudentIds);

        $dateFilter = $request->input('date');
        if (is_string($dateFilter) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateFilter)) {
            $query->whereDate('journal_date', $dateFilter);
        } else {
            $dateFilter = '';
        }

        if ($request->filled('q')) {
            $q = addcslashes(trim((string) $request->input('q')), '%_\\');
            $query->whereHas('student', fn ($s) => $s->where('name', 'like', "%{$q}%")->orWhere('nis', 'like', "%{$q}%"));
        }

        $journals = $query->latest('journal_date')
            ->paginate(15)
            ->withQueryString()
            ->through(fn (DailyJournal $journal) => [
                'id' => $journal->id,
                'student_id' => $journal->student_id,
                'student' => $journal->student ? [
                    'id' => $journal->student->id,
                    'name' => $journal->student->name,
                    'nis' => $journal->student->nis,
                    'initials' => collect(explode(' ', $journal->student->name))
                        ->filter()
                        ->take(2)
                        ->map(fn ($p) => mb_substr($p, 0, 1))
                        ->implode(''),
                ] : null,
                'journal_date' => $journal->journal_date?->toDateString(),
                'journal_date_formatted' => $journal->journal_date?->locale('id')->translatedFormat('j M Y'),
                'activity_summary' => $journal->activity_summary ?: 'Belum ada ringkasan kegiatan',
                'status' => $journal->status?->value,
                'status_label' => $journal->status === JournalStatus::Final ? 'Sudah disimpan' : 'Draf',
            ]);

        return Inertia::render('Guru/Journal', [
            'classroom' => $classroom ? [
                'id' => $classroom->id,
                'name' => $classroom->display_name,
            ] : null,
            'today_stats' => [
                'date_formatted' => today()->locale('id')->translatedFormat('l, j M Y'),
                'filled' => $filledToday,
                'total' => $totalStudents,
                'next_student_id' => $firstUnfilledStudent?->id,
            ],
            'filters' => [
                'date' => $request->input('date', ''),
                'q' => $request->input('q', ''),
            ],
            'journals' => $journals,
        ]);
    }

    public function show(Student $student, Request $request)
    {
        abort_unless(Student::visibleTo(auth()->user())->whereKey($student->id)->exists(), 403);

        $teacher = auth()->user()->teacher;
        $classroom = $teacher
            ? Classroom::where(fn ($q) => $q->where('homeroom_teacher_id', $teacher->id)->orWhereHas('teachers', fn ($t) => $t->where('teachers.id', $teacher->id)))
                ->whereHas('academicYear', fn ($q) => $q->where('is_active', true))
                ->first()
            : null;

        // Get all active classroom students for prev / next navigation
        $classStudents = Student::visibleTo($request->user())
            ->where('status', 'aktif')
            ->orderBy('name')
            ->get();

        $currentIndex = $classStudents->search(fn ($s) => $s->id === $student->id);
        $prevStudent = ($currentIndex !== false && $currentIndex > 0)
            ? ['id' => $classStudents[$currentIndex - 1]->id, 'name' => $classStudents[$currentIndex - 1]->name]
            : null;
        $nextStudent = ($currentIndex !== false && $currentIndex < $classStudents->count() - 1)
            ? ['id' => $classStudents[$currentIndex + 1]->id, 'name' => $classStudents[$currentIndex + 1]->name]
            : null;

        $requestedDate = $request->input('date');
        $parsedDate = (is_string($requestedDate) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $requestedDate))
            ? Carbon::createFromFormat('Y-m-d', $requestedDate, 'Asia/Jakarta')
            : today('Asia/Jakarta');
        $date = $parsedDate->toDateString();
        $dateFormatted = $parsedDate->copy()->locale('id')->translatedFormat('j M Y');

        $journal = DailyJournal::with('assessments')
            ->where('student_id', $student->id)
            ->whereDate('journal_date', $date)
            ->first();

        $allJournals = DailyJournal::with('assessments')
            ->where('student_id', $student->id)
            ->latest('journal_date')
            ->get()
            ->map(fn (DailyJournal $j) => $this->summary($j, true))
            ->values()
            ->all();

        $editWindowDays = (int) config('skms.journal_edit_days', 1);
        $isLocked = false;
        $canEdit = ! $journal || Gate::forUser($request->user())->allows('update', $journal);
        $lockedUntilDate = null;

        if ($journal && $journal->status === JournalStatus::Final) {
            $lockExpiry = $journal->journal_date->copy()->timezone('Asia/Jakarta')->endOfDay()->addDays($editWindowDays);
            $isLocked = $lockExpiry->lt(now('Asia/Jakarta'));
            $canEdit = ! $isLocked && Gate::forUser($request->user())->allows('update', $journal);
            $lockedUntilDate = $journal->journal_date->copy()->addDays($editWindowDays)->locale('id')->translatedFormat('j M Y');
        }

        $assessmentsMap = [];
        if ($journal) {
            foreach ($journal->assessments as $assessment) {
                $assessmentsMap[$assessment->aspect->value] = [
                    'level' => $assessment->level->value,
                    'note' => $assessment->note ?? '',
                ];
            }
        }

        return Inertia::render('Guru/JournalForm', [
            'student' => [
                'id' => $student->id,
                'name' => $student->name,
                'nis' => $student->nis,
            ],
            'classroom' => $classroom ? [
                'id' => $classroom->id,
                'name' => $classroom->display_name,
            ] : null,
            'date' => $date,
            'date_formatted' => $dateFormatted,
            'journal' => $journal ? [
                'id' => $journal->id,
                'activity_summary' => $journal->activity_summary,
                'status' => $journal->status->value,
                'finalized_at' => $journal->finalized_at?->toISOString(),
                'assessments' => $assessmentsMap,
            ] : null,
            'is_locked' => $isLocked,
            'can_edit' => $canEdit,
            'locked_until_date' => $lockedUntilDate,
            'prev_student' => $prevStudent,
            'next_student' => $nextStudent,
            'journals' => $allJournals,
        ]);
    }

    public function history(Request $request)
    {
        $teacher = $request->user()->teacher;
        $classroom = $teacher
            ? Classroom::with('academicYear')
                ->where(fn ($q) => $q->where('homeroom_teacher_id', $teacher->id)->orWhereHas('teachers', fn ($t) => $t->where('teachers.id', $teacher->id)))
                ->whereHas('academicYear', fn ($q) => $q->where('is_active', true))
                ->first()
            : null;

        $nowJakarta = now('Asia/Jakarta');
        $month = max(1, min(12, (int) ($request->integer('month') ?: $nowJakarta->month)));
        $year = max(2000, min(2100, (int) ($request->integer('year') ?: $nowJakarta->year)));
        $aspectFilter = $request->input('aspect') ?: 'all';

        $students = Student::visibleTo($request->user())
            ->where('status', 'aktif')
            ->orderBy('name')
            ->get();

        $selectedStudentId = (int) ($request->integer('student_id') ?: ($students->first()?->id ?? 0));
        $selectedStudent = $students->firstWhere('id', $selectedStudentId);

        $startOfMonth = Carbon::createFromDate($year, $month, 1, 'Asia/Jakarta')->startOfMonth();
        $endOfMonth = $startOfMonth->copy()->endOfMonth();
        $schoolDays = app(SchoolCalendarService::class)->schoolDays($startOfMonth, $endOfMonth)
            ->map(fn ($date) => [
                'date' => $date->toDateString(),
                'day_name' => $date->locale('id')->translatedFormat('D'),
                'day_number' => $date->day,
                'is_past_or_today' => $date->lte(today('Asia/Jakarta')),
            ])->all();

        $journalsQuery = DailyJournal::with(['student', 'assessments'])
            ->whereIn('student_id', $students->pluck('id'))
            ->whereMonth('journal_date', $month)
            ->whereYear('journal_date', $year);

        if ($selectedStudentId) {
            $journalsQuery->where('student_id', $selectedStudentId);
        }

        $journals = $journalsQuery->get();

        $journalsByDate = [];
        $levelCounts = [];
        foreach ($journals as $journal) {
            $dateKey = $journal->journal_date->toDateString();
            $assessments = [];
            foreach ($journal->assessments as $assessment) {
                $levelValue = $assessment->level->value;
                $assessments[$assessment->aspect->value] = [
                    'level' => $levelValue,
                    'note' => $assessment->note ?? '',
                ];
                if ($journal->status === JournalStatus::Final) {
                    $levelCounts[$levelValue] = ($levelCounts[$levelValue] ?? 0) + 1;
                }
            }
            $journalsByDate[$dateKey] = [
                'id' => $journal->id,
                'activity_summary' => $journal->activity_summary,
                'status' => $journal->status->value,
                'finalized_at' => $journal->finalized_at?->toISOString(),
                'assessments' => $assessments,
            ];
        }

        arsort($levelCounts);
        $dominantLevel = $levelCounts ? strtoupper((string) array_key_first($levelCounts)) : '—';

        $effectiveSchoolDays = array_filter($schoolDays, fn ($d) => $d['is_past_or_today']);
        $totalSchoolDays = count($effectiveSchoolDays);
        $filledDays = count(array_filter($effectiveSchoolDays, fn ($d) => isset($journalsByDate[$d['date']]) && $journalsByDate[$d['date']]['status'] === 'final'));
        $completionPercent = $totalSchoolDays > 0 ? (int) round(($filledDays / $totalSchoolDays) * 100) : 0;

        $availableMonths = [];
        $ayStart = $classroom?->academicYear?->start_date
            ? Carbon::parse($classroom->academicYear->start_date, 'Asia/Jakarta')->startOfMonth()
            : $startOfMonth->copy()->subMonths(5)->startOfMonth();
        for ($i = 0; $i < 12; $i++) {
            $cursor = $ayStart->copy()->addMonths($i);
            $availableMonths[] = [
                'value' => "{$cursor->year}-{$cursor->month}",
                'label' => $cursor->copy()->locale('id')->translatedFormat('F Y'),
            ];
        }
        $currentKey = "{$year}-{$month}";
        if (! collect($availableMonths)->contains('value', $currentKey)) {
            array_unshift($availableMonths, [
                'value' => $currentKey,
                'label' => $startOfMonth->copy()->locale('id')->translatedFormat('F Y'),
            ]);
        }

        return Inertia::render('Guru/JournalHistory', [
            'classroom' => $classroom ? [
                'id' => $classroom->id,
                'name' => $classroom->display_name,
            ] : null,
            'students' => $students->map(fn ($s) => ['id' => $s->id, 'name' => $s->name, 'nis' => $s->nis])->values()->all(),
            'selected_student' => $selectedStudent ? [
                'id' => $selectedStudent->id,
                'name' => $selectedStudent->name,
                'nis' => $selectedStudent->nis,
            ] : null,
            'month' => $month,
            'year' => $year,
            'month_name' => $startOfMonth->copy()->locale('id')->translatedFormat('F Y'),
            'available_months' => $availableMonths,
            'aspect_filter' => $aspectFilter,
            'school_days' => $schoolDays,
            'journals_by_date' => $journalsByDate,
            'stats' => [
                'filled_days' => $filledDays,
                'total_days' => $totalSchoolDays,
                'attendance_percent' => $completionPercent,
                'dominant_level' => $dominantLevel,
            ],
            'journals' => $journals->map(fn ($j) => $this->summary($j, true))->values()->all(),
        ]);
    }

    public function store(Request $r, JournalService $s)
    {
        abort_unless($r->user()->teacher, 403);
        $data = $r->validate([
            'student_id' => 'required|integer',
            'classroom_id' => 'required|integer',
            'journal_date' => 'required|date',
            'activity_summary' => 'nullable|string|max:5000',
            'assessments' => 'nullable|array',
            'id' => 'nullable|integer',
        ]);

        $journal = $s->saveDraft($data, $r->user()->teacher);

        if ($r->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'journal_id' => $journal->id,
                'saved_at' => now('Asia/Jakarta')->format('H.i'),
            ]);
        }

        return back()->with('saved_at', now('Asia/Jakarta')->format('H.i'));
    }

    public function finalize(DailyJournal $journal, Request $r, JournalService $s)
    {
        abort_unless($r->user()->teacher, 403);
        $data = $r->validate([
            'activity_summary' => 'nullable|string|max:5000',
            'assessments' => 'required|array',
        ]);

        $finalized = $s->finalize($journal, $data, $r->user()->teacher);

        if ($r->wantsJson()) {
            return response()->json([
                'status' => 'final',
                'journal_id' => $finalized->id,
                'saved_at' => now('Asia/Jakarta')->format('H.i'),
            ]);
        }

        return back();
    }

    private function summary(DailyJournal $journal, bool $withAssessments = false): array
    {
        $summary = [
            'id' => $journal->id,
            'student' => $journal->student ? ['id' => $journal->student->id, 'name' => $journal->student->name] : null,
            'journal_date' => $journal->journal_date?->toDateString(),
            'activity_summary' => $journal->activity_summary,
            'status' => $journal->status?->value,
            'finalized_at' => $journal->finalized_at?->toISOString(),
        ];
        if ($withAssessments) {
            $summary['assessments'] = $journal->assessments->map(fn ($assessment) => [
                'id' => $assessment->id,
                'aspect' => $assessment->aspect?->value,
                'level' => $assessment->level?->value,
                'note' => $assessment->note,
            ])->values()->all();
        }

        return $summary;
    }
}
