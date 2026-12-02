import { Head, Link, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { ArrowLeftRight, Check, ChevronRight } from 'lucide-react';
import { getParentLayout } from '@/Layouts/ParentLayout';
import BottomSheet from '@/Components/BottomSheet';
import EmptyState from '@/Components/EmptyState';
import Pagination, { PageData } from '@/Components/Pagination';
import SegmentedControl from '@/Components/SegmentedControl';
import StatusCapsule from '@/Components/StatusCapsule';

type Student = { id: number; name: string; nis: string; classroom?: string | null };
type Year = { id: number; name: string; is_active: boolean };
type Invoice = { id: number; invoice_number: string; status: string; amount: number; discount_amount: number; net_amount: number; due_date: string; paid_at?: string | null; period_month: number; period_year: number; student?: Student | null; rejection_reason?: string | null };
type Props = { invoices: PageData<Invoice>; students: Student[]; activeStudentId?: number | null; academicYears: Year[]; selectedAcademicYearId?: number | null; unpaidCount: number };
const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const money = (value: number) => `Rp ${value.toLocaleString('id-ID')}`;
const date = (value: string) => new Date(value).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });

export default function Invoices({ invoices, students, activeStudentId, academicYears, selectedAcademicYearId, unpaidCount }: Props) {
    const p = usePage().props as { appName?: string; schoolSettings?: Record<string, string> };
    const [switching, setSwitching] = useState(false);
    const student = students.find(item => item.id === activeStudentId);
    const selectYear = (id: number) => router.get('/ortu/tagihan', { student_id: activeStudentId, academic_year_id: id }, { preserveState: true, replace: true });
    const statusNote = (invoice: Invoice) => {
        if (invoice.status === 'lunas' && invoice.paid_at) return `Dibayar ${date(invoice.paid_at)}`;
        if (invoice.status === 'menunggu_verifikasi') return 'Menunggu pengecekan bukti transfer';
        if (invoice.status === 'ditolak') return invoice.rejection_reason ?? 'Bukti pembayaran ditolak';
        return `Jatuh tempo ${date(invoice.due_date)}`;
    };
    return (
        <div className="parent-invoices-wrapper">
            <Head title="Tagihan" />
            <BottomSheet open={switching} title="Pilih Anak" onClose={() => setSwitching(false)}>
                <div className="child-options">
                    {students.map(child => {
                        const isCurrent = child.id === activeStudentId;
                        return (
                            <Link
                                key={child.id}
                                href={`/ortu/tagihan?student_id=${child.id}&academic_year_id=${selectedAcademicYearId ?? ''}`}
                                aria-current={isCurrent ? 'true' : undefined}
                                onClick={() => setSwitching(false)}
                                className="child-option-card"
                            >
                                <div className="child-option-avatar">
                                    {child.name.split(' ').map(part => part[0]).slice(0, 2).join('')}
                                </div>
                                <div className="child-option-info">
                                    <strong>{child.name}</strong>
                                    <span>{child.classroom ?? 'Belum ada kelompok'} · NIS {child.nis}</span>
                                </div>
                                {isCurrent && (
                                    <span className="child-option-badge">
                                        <Check size={14} strokeWidth={2.5} /> Aktif
                                    </span>
                                )}
                            </Link>
                        );
                    })}
                </div>
            </BottomSheet>

            {/* Top Segment / Hero Container (White Surface) */}
            <section className="w-full bg-[var(--surface)] pt-8 pb-8 sm:pt-12 sm:pb-12 border-b border-[var(--separator)]">
                <div className="w-full max-w-[840px] mx-auto px-5 sm:px-8 flex flex-col gap-6">
                    <div className="flex flex-col gap-2">
                        <h1 className="text-[34px] sm:text-[44px] font-semibold text-[var(--text)] tracking-tight leading-[1.1] m-0">
                            Tagihan
                        </h1>

                        <div className="flex flex-wrap items-center gap-2.5 text-[var(--text-2)] text-[15px] sm:text-[17px]">
                            <span>
                                {student?.name ?? 'Belum ada anak aktif'} · {student?.classroom ?? 'Belum ada kelompok'}
                            </span>
                            {student && students.length > 1 && (
                                <button
                                    type="button"
                                    onClick={() => setSwitching(true)}
                                    className="parent-switcher"
                                    aria-label="Pilih profil anak"
                                >
                                    <ArrowLeftRight size={13} strokeWidth={2.2} aria-hidden="true" />
                                    <span>Pilih Anak</span>
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5 pt-1">
                        <div className="flex items-baseline gap-3">
                            <span className="text-[48px] sm:text-[60px] font-semibold text-[var(--text)] tabular-nums tracking-tight leading-none">
                                {unpaidCount}
                            </span>
                            <span className="text-[16px] sm:text-[18px] text-[var(--text-2)] font-normal leading-snug">
                                tagihan belum dibayar
                            </span>
                        </div>

                        {academicYears.length > 0 && (
                            <div className="w-fit max-w-full shrink-0">
                                <SegmentedControl
                                    options={academicYears.map(year => year.name)}
                                    value={academicYears.find(year => year.id === selectedAcademicYearId)?.name ?? ''}
                                    onChange={name => {
                                        const year = academicYears.find(item => item.name === name);
                                        if (year) selectYear(year.id);
                                    }}
                                />
                            </div>
                        )}
                    </div>
                </div>
            </section>

            {/* List Section (Canvas Gray Surface) */}
            <section className="w-full flex-1 bg-[var(--bg)] py-8 sm:py-12">
                <div className="w-full max-w-[840px] mx-auto px-5 sm:px-8 flex flex-col">
                    {invoices.data.length === 0 ? (
                        <div className="p-10 sm:p-12 bg-white rounded-[20px] sm:rounded-[24px] border border-[var(--separator)] text-center text-[var(--text-2)]">
                            <EmptyState>Belum ada tagihan untuk tahun ajaran ini.</EmptyState>
                        </div>
                    ) : (
                        <div className="w-full bg-white rounded-[20px] sm:rounded-[24px] border border-[var(--separator)] overflow-hidden flex flex-col divide-y divide-[var(--separator)]">
                            {invoices.data.map(invoice => (
                                <Link
                                    key={invoice.id}
                                    href={`/ortu/tagihan/${invoice.id}`}
                                    className="min-h-[84px] px-5 sm:px-7 py-4 sm:py-5 flex items-center justify-between gap-4 hover:bg-[#FAFAFC] transition-colors group"
                                >
                                    <div className="flex flex-col justify-center gap-1.5 min-w-0 flex-1">
                                        <span className="text-[17px] sm:text-[18px] font-semibold text-[var(--text)] leading-snug">
                                            {months[invoice.period_month - 1]} {invoice.period_year}
                                        </span>
                                        <div className="flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-2 text-[14px] sm:text-[15px] leading-snug">
                                            <span className="font-semibold text-[var(--text)] tabular-nums shrink-0">
                                                {money(invoice.net_amount)}
                                            </span>
                                            <span className="hidden sm:inline text-[var(--separator)] select-none" aria-hidden="true">·</span>
                                            <span className={invoice.status === 'ditolak' ? 'text-[#C4271B] font-medium' : 'text-[var(--text-2)]'}>
                                                {statusNote(invoice)}
                                            </span>
                                        </div>
                                        <div className="sm:hidden pt-1">
                                            <StatusCapsule status={invoice.status} />
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-3 shrink-0">
                                        <span className="hidden sm:inline-flex">
                                            <StatusCapsule status={invoice.status} />
                                        </span>
                                        <ChevronRight size={18} className="text-[var(--text-3)] group-hover:text-[var(--text)] transition-colors" aria-hidden="true" />
                                    </div>
                                </Link>
                            ))}
                        </div>
                    )}

                    {invoices.data.length > 0 && (
                        <p className="text-center text-[14px] text-[var(--text-2)] mt-6">
                            Ketuk baris tagihan untuk melihat rincian pembayaran atau mengunggah ulang bukti.
                        </p>
                    )}

                    {invoices.last_page > 1 && (
                        <div className="mt-6 flex justify-center">
                            <Pagination page={invoices} />
                        </div>
                    )}
                </div>
            </section>
        </div>
    );
}

Invoices.layout = getParentLayout;

