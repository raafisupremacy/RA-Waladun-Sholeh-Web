# E2E verification

Jalankan `npm run e2e`. Skrip memvalidasi `.env.e2e` dan menolak database selain path proyek `database/e2e.sqlite`. Setiap project viewport dijalankan bergiliran dengan satu worker dan database E2E yang di-reset/di-seed sebelum putaran tersebut. Ini memisahkan perubahan data antarviewport tanpa melewati alur bisnis pada mobile/tablet.

Struktur utama: `playwright.config.ts`, `e2e/run.mjs`, `e2e/helpers/`, smoke, safety, business-flows dan custom-select specs. Tiga viewport: 390, 834, 1440 px. Runner menyalakan server PHP langsung memakai router Laravel di port 8100 dan menunggu proses server berhenti setelah setiap putaran, agar tidak meninggalkan child server di Windows.

JSON per project berada di `e2e-results/mobile.json`, `tablet.json`, `desktop.json`. Laporan HTML berada di `e2e-results/report/<project>`; buka misalnya dengan `npx playwright show-report e2e-results/report/mobile`. `checkPage` memeriksa overflow dan menggagalkan pelanggaran axe serious/critical pada smoke dashboard; tes pembukaan halaman utama memeriksa respons dan teks galat, bukan pixel comparison.

Clipboard memakai izin hanya pada browser context pengujian. Tombol cetak diperiksa melalui event `beforeprint`; pengujian tidak mencetak ke printer fisik. Akun dan unggahan hanya fixture E2E.

Suite ini hanya memakai SQLite E2E. Suite tidak boleh membuka koneksi MySQL `skms`.
