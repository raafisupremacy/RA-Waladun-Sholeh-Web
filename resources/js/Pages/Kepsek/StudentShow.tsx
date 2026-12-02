import { Head, Link } from '@inertiajs/react';
import { getPrincipalLayout } from '@/Layouts/PrincipalLayout';
import StatusCapsule from '@/Components/StatusCapsule';

type Student = {
    id: number;
    name: string;
    nis: string;
    birth_date?: string | null;
    gender?: string | null;
    status: string;
    guardians: { name: string; phone?: string; email?: string; relationship?: string }[];
    enrollments: { id: number; classroom?: string; academic_year?: string; status: string }[];
    invoices: { id: number; invoice_number: string; period_month: number; period_year: number; amount: number; status: string }[];
};

const rupiah = (value: number) => `Rp ${value.toLocaleString('id-ID')}`;
const genderLabel = (gender?: string | null) =>
    gender === 'L' ? 'Laki-laki' : gender === 'P' ? 'Perempuan' : gender ?? '—';

export default function StudentShow({ student }: { student: Student }) {
    return (
        <>
            <Head title={`Siswa ${student.name}`} />
            <div className="mb-8">
                <p className="text-sm text-stone-500">Data siswa</p>
                <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-stone-900">{student.name}</h1>
                <p className="text-stone-500 mt-1">NIS {student.nis}</p>
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
                <section className="tile space-y-3">
                    <h2 className="text-xl font-semibold">Identitas</h2>
                    <p className="text-stone-700">{student.birth_date ?? '—'} · {genderLabel(student.gender)}</p>
                    <div>
                        <StatusCapsule status={student.status} />
                    </div>
                </section>
                <section className="tile">
                    <h2 className="text-xl font-semibold mb-4">Orang tua</h2>
                    {student.guardians.length === 0 ? (
                        <p className="text-sm text-stone-500">Belum ada data orang tua terhubung.</p>
                    ) : (
                        student.guardians.map((guardian, idx) => (
                            <p key={`${guardian.name}-${guardian.email ?? idx}`} className="py-2 border-b border-stone-100 last:border-b-0 text-sm text-stone-700">
                                <span className="font-semibold text-stone-900">{guardian.name}</span> · {guardian.phone ?? '—'} · {guardian.email ?? '—'}
                            </p>
                        ))
                    )}
                </section>
                <section className="tile">
                    <h2 className="text-xl font-semibold mb-4">Kelas dan riwayat</h2>
                    {student.enrollments.length === 0 ? (
                        <p className="text-sm text-stone-500">Belum ada riwayat penempatan kelas.</p>
                    ) : (
                        student.enrollments.map((enrollment) => (
                            <div key={enrollment.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 border-b border-stone-100 last:border-b-0 text-sm">
                                <span>{enrollment.classroom ?? 'Belum ada kelas'} · {enrollment.academic_year ?? '—'}</span>
                                <StatusCapsule status={enrollment.status} />
                            </div>
                        ))
                    )}
                </section>
                <section className="tile">
                    <h2 className="text-xl font-semibold mb-4">Ringkasan tagihan</h2>
                    {student.invoices.length === 0 ? (
                        <p className="text-sm text-stone-500">Belum ada riwayat tagihan.</p>
                    ) : (
                        student.invoices.map((invoice) => (
                            <div key={invoice.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 border-b border-stone-100 last:border-b-0 text-sm">
                                <span className="font-mono text-stone-700">{invoice.invoice_number}</span>
                                <div className="flex items-center gap-2">
                                    <span className="font-semibold text-stone-900">{rupiah(invoice.amount)}</span>
                                    <StatusCapsule status={invoice.status} />
                                </div>
                            </div>
                        ))
                    )}
                </section>
            </div>
            <Link href="/kepsek/laporan-evaluasi" className="inline-flex mt-6 text-[var(--primary)] font-semibold hover:underline">
                Buka laporan evaluasi
            </Link>
        </>
    );
}

StudentShow.layout = getPrincipalLayout;
