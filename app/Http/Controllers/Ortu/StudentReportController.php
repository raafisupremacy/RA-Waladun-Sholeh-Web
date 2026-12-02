<?php

namespace App\Http\Controllers\Ortu;

use App\Http\Controllers\Controller;
use App\Models\AcademicYear;
use App\Models\Student;
use App\Services\ParentStudentContext;
use App\Services\ReportService;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class StudentReportController extends Controller
{
    public function pdf(Request $request, Student $student, ParentStudentContext $context, ReportService $reports)
    {
        abort_unless($context->students($request->user())->contains('id', $student->id), 403);
        $year = AcademicYear::where('is_active', true)->firstOrFail();
        $period = in_array($request->input('period'), ['semester_1', 'semester_2'], true) ? $request->input('period') : 'semester_1';
        $safeNis = Str::slug($student->nis) ?: (string) $student->id;

        return Pdf::loadView('exports.student-report', [
            'report' => $reports->studentReport($student, $year, $period),
        ])->setPaper('a4')->download("rapor-{$safeNis}.pdf");
    }
}
