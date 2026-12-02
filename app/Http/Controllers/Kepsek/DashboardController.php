<?php

namespace App\Http\Controllers\Kepsek;

use App\Http\Controllers\Controller;
use App\Models\AcademicYear;
use App\Models\SchoolSetting;
use App\Models\Student;
use App\Services\ReportService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Inertia\Inertia;

class DashboardController extends Controller
{
    public function index(Request $request, ReportService $reports)
    {
        $yearId = $request->integer('academic_year_id');
        $year = $yearId ? AcademicYear::find($yearId) : AcademicYear::where('is_active', true)->first();
        if (! $year) {
            $year = AcademicYear::latest('start_date')->first();
        }

        $month = max(1, min(12, $request->integer('month') ?: now()->month));
        $periodYear = now()->year;
        $startYear = now()->year;
        $endYear = now()->year;
        if ($year && $year->start_date && $year->end_date) {
            $startYear = Carbon::parse($year->start_date)->year;
            $endYear = Carbon::parse($year->end_date)->year;
            $periodYear = ($month >= 7) ? $startYear : $endYear;
        }

        $summary = $reports->tuitionSummary($month, $periodYear, $year?->id);
        $trendAsOf = $year?->end_date
            ? now('Asia/Jakarta')->min(Carbon::parse($year->end_date, 'Asia/Jakarta')->endOfDay())
            : now('Asia/Jakarta');
        $trend = $reports->activeStudentTrend($year?->id, 4, $trendAsOf);
        $journalCompletion = $reports->journalCompletion($month, $periodYear, $year?->id);
        $overdue = $reports->overdueStudents(30, $year?->id);
        $settings = SchoolSetting::whereIn('key', ['semester_1_start', 'semester_1_end', 'semester_2_start', 'semester_2_end'])->pluck('value', 'key');
        $today = now('Asia/Jakarta')->startOfDay();
        $sem1Start = ! empty($settings['semester_1_start']) ? Carbon::parse($settings['semester_1_start'], 'Asia/Jakarta')->startOfDay() : null;
        $sem1End = ! empty($settings['semester_1_end']) ? Carbon::parse($settings['semester_1_end'], 'Asia/Jakarta')->startOfDay() : null;
        $sem2Start = ! empty($settings['semester_2_start']) ? Carbon::parse($settings['semester_2_start'], 'Asia/Jakarta')->startOfDay() : null;
        $sem2End = ! empty($settings['semester_2_end']) ? Carbon::parse($settings['semester_2_end'], 'Asia/Jakarta')->startOfDay() : null;

        $semester = collect([
            ['name' => 'Semester 1', 'start' => $sem1Start, 'end' => $sem1End, 'raw_start' => $settings['semester_1_start'] ?? null, 'raw_end' => $settings['semester_1_end'] ?? null],
            ['name' => 'Semester 2', 'start' => $sem2Start, 'end' => $sem2End, 'raw_start' => $settings['semester_2_start'] ?? null, 'raw_end' => $settings['semester_2_end'] ?? null],
        ])->filter(fn ($s) => $s['start'] && $s['end'])->first(fn ($s) => $today->between($s['start'], $s['end']));

        if ($semester) {
            $semesterProgress = [
                'name' => $semester['name'],
                'start' => $semester['raw_start'],
                'end' => $semester['raw_end'],
                'days_total' => (int) $semester['start']->diffInDays($semester['end']) + 1,
                'days_elapsed' => (int) $semester['start']->diffInDays($today) + 1,
            ];
        } elseif ($sem1Start && $today->lt($sem1Start)) {
            $semesterProgress = ['name' => 'Semester 1 belum dimulai'];
        } elseif ($sem1End && $sem2Start && $today->gt($sem1End) && $today->lt($sem2Start)) {
            $semesterProgress = ['name' => 'Libur antar semester'];
        } else {
            $semesterProgress = ['name' => 'Semester telah berakhir'];
        }

        $activeStudentsCount = Student::where('status', 'aktif')
            ->when($year?->id, fn ($q) => $q->whereHas('enrollments', fn ($e) => $e->where('academic_year_id', $year->id)->where('status', 'aktif')))
            ->count();

        return Inertia::render('Kepsek/Dashboard', [
            'month' => $month,
            'year' => $periodYear,
            'startYear' => $startYear,
            'endYear' => $endYear,
            'academicYearId' => $year?->id,
            'academicYears' => AcademicYear::latest('start_date')->get(['id', 'name']),
            'summary' => $summary,
            'trend' => $trend,
            'activeStudentsCount' => $activeStudentsCount,
            'journalCompletion' => $journalCompletion,
            'overdue' => $overdue,
            'semesterProgress' => $semesterProgress,
        ]);
    }
}
