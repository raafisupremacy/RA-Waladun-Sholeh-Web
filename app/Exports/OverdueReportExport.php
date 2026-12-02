<?php

namespace App\Exports;

use Maatwebsite\Excel\Concerns\FromArray;
use Maatwebsite\Excel\Concerns\WithHeadings;
use Maatwebsite\Excel\Concerns\WithStrictNullComparison;

class OverdueReportExport implements FromArray, WithHeadings, WithStrictNullComparison
{
    public function __construct(private array $rows) {}

    public function headings(): array
    {
        return ['Siswa', 'Kelas', 'Bulan menunggak', 'Hari terlambat', 'Nominal'];
    }

    public function array(): array
    {
        $rows = collect($this->rows)->map(fn ($row) => [
            $this->safeCell($row['student_name']), $this->safeCell($row['classroom']), $this->safeCell($row['months']), (int) $row['late_days'], (int) $row['amount'],
        ])->all();
        $rows[] = ['Total', '', '', '', (int) collect($this->rows)->sum('amount')];

        return $rows;
    }

    private function safeCell(?string $value): string
    {
        $value = (string) ($value ?? '');

        return preg_match('/^[=+\-@\t\r]/', $value) ? "'".$value : $value;
    }
}
