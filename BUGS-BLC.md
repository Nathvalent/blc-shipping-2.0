# Laporan Temuan Bug & Masalah Teknis: BLC Shipping Simulation System (Full-Stack Audit)

Dokumen ini memuat audit komprehensif terhadap sistem **BLC Shipping System**, mencakup arsitektur **Frontend (`blc-shipping-frontend`)** dan **Backend (`blc-shipping-backend`)**. Seluruh temuan dikelompokkan berdasarkan modul dan tingkat urgensi (Severity), dilengkapi dengan lokasi file dan baris kode yang presisi, analisis akar penyebab masalah (*root cause*), dampak (*impact*), serta rekomendasi perbaikan teknis.

---

## STRUKTUR DOKUMEN & DAFTAR ISI

### [BAGIAN 1: AUDIT FRONTEND (blc-shipping-frontend)](#bagian-1-audit-frontend-blc-shipping-frontend)
1. [Kategori 1: Autentikasi, Route Guard & Session Management](#1-autentikasi-route-guard--session-management)
2. [Kategori 2: Core Simulation & Gameplay Logic](#2-core-simulation--gameplay-logic)
3. [Kategori 3: Realtime WebSockets & Synchronization](#3-realtime-websockets--synchronization)
4. [Kategori 4: Admin & Sales Call Cards Management](#4-admin--sales-call-cards-management)
5. [Kategori 5: Room & Ship Layout Management](#5-room--ship-layout-management)
6. [Kategori 6: Inkompatibilitas Library (TanStack Query v5 & Dependency)](#6-inkompatibilitas-library-tanstack-query-v5--dependency)
7. [Kategori 7: File Sampah (Junk), Dead Code & Performa](#7-file-sampah-junk-dead-code--performa)
8. [Ringkasan Prioritas Perbaikan Frontend](#ringkasan-prioritas-perbaikan-front-end)

### [BAGIAN 2: AUDIT BACKEND (blc-shipping-backend)](#bagian-2-audit-backend-blc-shipping-backend)
1. [Kategori 1: Keamanan, Autentikasi & Otorisasi (Security & Access Control)](#1-keamanan-autentikasi--otorisasi-security--access-control)
2. [Kategori 2: Routing & Middleware Issues (Dead Endpoints & Param Mismatch)](#2-routing--middleware-issues-dead-endpoints--param-mismatch)
3. [Kategori 3: Logika Kartu & Deck (Card, Container & Generation)](#3-logika-kartu--deck-card-container--generation)
4. [Kategori 4: Logika Pergerakan & Multiplayer State (ShipBay, CardTemporary, Moves)](#4-logika-pergerakan--multiplayer-state-shipbay-cardtemporary-moves)
5. [Kategori 5: Perhitungan Finansial & Kinerja (Financial Summary & Penalties)](#5-perhitungan-finansial--kinerja-financial-summary--penalties)
6. [Kategori 6: Database, Eloquent Casting & Serialisasi (Double Encoding & Truncation)](#6-database-eloquent-casting--serialisasi-double-encoding--truncation)
7. [Kategori 7: Reliabilitas, Exception Handling & Rate Limiting](#7-reliabilitas-exception-handling--rate-limiting)
8. [Ringkasan Prioritas Perbaikan Backend](#ringkasan-prioritas-perbaikan-backend)

### [BAGIAN 3: HASIL VERIFIKASI INTEGRASI END-TO-END (FRONTEND + BACKEND)](#bagian-3-hasil-verifikasi-integrasi-end-to-end-frontend--backend)
1. [Status Validitas Seluruh Bug (Verifikasi False Positive)](#1-status-validitas-seluruh-bug-verifikasi-false-positive)
2. [Matriks Dampak Gabungan & Efek Domino (Cascading Failure Analysis)](#2-matriks-dampak-gabungan--efek-domino-cascading-failure-analysis)
3. [Catatan Ralat & Penegasan Teknis Interaksi Sistem](#3-catatan-ralat--penegasan-teknis-interaksi-sistem)

---

# BAGIAN 1: AUDIT FRONTEND (blc-shipping-frontend)

---

## 1. Autentikasi, Route Guard & Session Management

---

### [BUG-AUTH-01] Missing Loading State di AppContext Memicu Redirect Trap saat Page Refresh
- **File:** `src/context/AppContext.jsx` (L7-32) & `src/App.jsx` (L60-185)
- **Tingkat Urgensi:** CRITICAL
- **Penjelasan Masalah:**
  Pada saat pertama kali halaman dimuat atau di-refresh oleh pengguna yang telah login, state `user` diinisialisasi dengan `null`. Fungsi `getUser()` dijalankan secara asynchronous di dalam `useEffect`.
  Sementara itu, di `App.jsx`, rute-rute terproteksi mengevaluasi:
  ```jsx
  element={user ? <AdminLayout><AdminHome /></AdminLayout> : <Login />}
  ```
  Karena pada render pertama `user` masih bernilai `null` (sebelum API request `/api/user` selesai), `App.jsx` langsung me-render `<Login />` meskipun token valid tersimpan di `sessionStorage`.
- **Dampak:** Pengguna yang me-refresh browser di halaman `/admin-home`, `/user-home`, atau rute lainnya langsung terlempar ke form Login atau mengalami glitch rendering.
- **Rekomendasi Perbaikan:**
  Tambahkan state `isLoadingAuth` atau `authChecking` pada `AppContext`. Tampilkan loading spinner sampai pemeriksaan auth awal selesai sebelum me-render rute.

---

### [BUG-AUTH-02] Ketiadaan Role-Based Access Control (RBAC) pada Route Protection
- **File:** `src/App.jsx` (L100-186)
- **Tingkat Urgensi:** HIGH
- **Penjelasan Masalah:**
  Semua rute admin (`/admin-home`, `/admin-create-admin`, `/admin-create-user`, `/admin-create-sales-call-cards/:deckId`, `/admin-decks`, `/rooms/:roomId/detail`, `/bay-layouts`) hanya mengecek `user ? ... : <Login />`.
  Tidak ada verifikasi apakah `user.is_admin` bernilai `true` / `1`.
  Selain itu, rute `/rooms/:roomId` dan `/simulation/:roomId` dibiarkan terbuka tanpa proteksi auth sama sekali.
- **Dampak:** Peserta simulasi (user biasa/mahasiswa) yang sedang login dapat mengetik langsung URL rute admin di address bar browser dan mengakses antarmuka administrator.
- **Rekomendasi Perbaikan:**
  Buat komponen wrapper seperti `<ProtectedRoute allowedRoles={['admin']}>` yang memverifikasi `user.is_admin` sebelum menampilkan layout admin.

---

### [BUG-AUTH-03] Objek Kosong `setUser({})` pada Logout Menyebabkan State Auth Palsu
- **File:** `src/components/admins/AdminNavbar.jsx` (L52) & `src/components/users/UserNavbar.jsx` (L25)
- **Tingkat Urgensi:** HIGH
- **Penjelasan Masalah:**
  Saat fungsi logout dipanggil:
  ```javascript
  sessionStorage.removeItem("token");
  setToken(null);
  setUser({}); // <-- BUG
  navigate("/login");
  ```
  Di dalam JavaScript, objek kosong `{}` bertipe boolean adalah **truthy** (`Boolean({}) === true`).
  Jika pengguna kembali menavigasi sebelum halaman di-reload, pengecekan `user ?` di `App.jsx` tetap bernilai `true`. Komponen akan mencoba membaca `user.name` atau `user.id` dari `{}` yang menghasilkan `undefined` atau runtime crash.
- **Dampak:** Sesi logout tidak bersih, berpotensi membiarkan pengguna mengakses halaman terproteksi dalam kondisi state rusak.
- **Rekomendasi Perbaikan:**
  Ganti `setUser({})` menjadi `setUser(null)`.

---

### [BUG-AUTH-04] Proses Logout Terhenti Jika Server Mengembalikan Error / Token Expired
- **File:** `src/components/admins/AdminNavbar.jsx` (L38-57) & `src/components/users/UserNavbar.jsx` (L11-30)
- **Tingkat Urgensi:** MEDIUM
- **Penjelasan Masalah:**
  Pembersihan session dan navigasi ke login berada di dalam blok `try` setelah memanggil API endpoint logout:
  ```javascript
  try {
    await api.post("users/logout", ...);
    sessionStorage.removeItem("token");
    setToken(null);
    setUser(null);
    navigate("/login");
  } catch (error) {
    console.error("Logout error:", error);
  }
  ```
  Jika token sudah kadaluarsa (HTTP 401) atau server sedang mengalami down/network error, eksekusi melompat ke blok `catch`. Akibatnya sessionStorage tidak dibersihkan dan user tidak diarahkan ke login.
- **Dampak:** User tidak bisa keluar (logout) dari aplikasi ketika sesi telah expired.
- **Rekomendasi Perbaikan:**
  Pindahkan pembersihan token, reset state user, dan `navigate("/login")` ke blok `finally`.

---

### [BUG-AUTH-05] Pembacaan Token dari `localStorage` pada `EditRoomModal.jsx`
- **File:** `src/components/admins/home/EditRoomModal.jsx` (L883)
- **Tingkat Urgensi:** HIGH
- **Penjelasan Masalah:**
  Pada baris 883:
  ```jsx
  <DeckPreviewModal isOpen={showDeckPreview} onClose={() => setShowDeckPreview(false)} deckId={selectedDeck.id} token={localStorage.getItem("token")} />
  ```
  Aplikasi BLC Shipping menyimpan token di `sessionStorage` (sesuai implementasi `AppContext` dan `Login.jsx`), bukan `localStorage`. Pemanggilan `localStorage.getItem("token")` menghasilkan `null`.
- **Dampak:** Modal preview deck di dalam modal edit room gagal memuat data deck dan menampilkan error otentikasi.
- **Rekomendasi Perbaikan:**
  Gunakan `token` dari `useContext(AppContext)` atau `sessionStorage.getItem("token")`.

---

### [BUG-AUTH-06] Ketiadaan Axios Request Interceptor untuk Authorization Header
- **File:** `src/axios/axios.js` (L5-12)
- **Tingkat Urgensi:** HIGH
- **Penjelasan Masalah:**
  Instans Axios `api` tidak memiliki request interceptor otomatis untuk Authorization header. Setiap komponen frontend harus menyisipkan `{ headers: { Authorization: `Bearer ${token}` } }` secara manual. Hal ini memicu kelalaian di banyak tempat di mana request POST/PUT/DELETE dijalankan tanpa header (lihat kategori Admin).
- **Dampak:** Potensi human-error tinggi dan menyebabkan berbagai request API gagal dengan 401 Unauthorized.
- **Rekomendasi Perbaikan:**
  Pasang request interceptor di `axios.js`:
  ```javascript
  api.interceptors.request.use((config) => {
    const token = sessionStorage.getItem("token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  });
  ```

---

## 2. Core Simulation & Gameplay Logic

---

### [BUG-SIM-01] Fitur "Discharge All" Mengunci Permainan Permanen di Section 1
- **File:** `src/pages/Simulation.jsx` (L1352-1376, L1451-1461)
- **Tingkat Urgensi:** CRITICAL
- **Penjelasan Masalah:**
  1. Ketika user mengklik tombol "Discharge All", kontainer sasaran dipindahkan dari bay ke dock (`area: docks-...`) di dalam array `droppedItems`.
  2. Namun, `useEffect` yang menghitung target kontainer yang wajib di-discharge (`containersToDischarge`) hanya memfilter:
     ```javascript
     const containersToDischarge = droppedItems.filter((item) => {
       const destination = containerDestinationsCache[item.id];
       return destination && destination.trim().toUpperCase() === port.trim().toUpperCase();
     });
     ```
     Efek ini TIDAK mengecek apakah kontainer berada di ship bay (`item.area.startsWith("bay-")`)!
  3. Karena kontainer yang dipindahkan ke dock masih ada di dalam `droppedItems` dengan tujuan yang sama, kontainer tersebut TETAP masuk ke dalam daftar `targetContainers`.
  4. Fungsi `canProceedToSectionTwo()` mensyaratkan `targetContainers.length === 0`.
- **Dampak:** Pemain tidak akan pernah bisa melanjutkan ke Section 2 setelah menekan "Discharge All" dan terkunci permanen dengan pesan: *"Please discharge all containers destined for your port first!"*.
- **Rekomendasi Perbaikan:**
  Filter kontainer yang harus di-discharge harus menyertakan kondisi bahwa kontainer masih berada di bay:
  ```javascript
  return item.area?.startsWith("bay-") && destination && destination.trim().toUpperCase() === port.trim().toUpperCase();
  ```

---

### [BUG-SIM-02] Tabrakan Posisi Slot Dock (Slot Collision) pada `handleDischargeAll`
- **File:** `src/pages/Simulation.jsx` (L1417-1434)
- **Tingkat Urgensi:** HIGH
- **Penjelasan Masalah:**
  Saat mencari slot dermaga kosong untuk discharge massal:
  ```javascript
  for (let i = 0; i < 1000; i++) {
    const position = `docks-${i}`;
    if (!droppedItems.some((item) => item.area === position)) {
      firstAvailableDockPosition = i;
      break;
    }
  }
  ...
  const dockPosition = firstAvailableDockPosition + i;
  ```
  Kode hanya mencari slot pertama yang kosong, lalu menempatkan kontainer berikutnya pada `firstAvailableDockPosition + i` secara linear tanpa memeriksa apakah slot `+ i` tersebut sudah terisi kontainer lain.
- **Dampak:** Jika di dermaga sudah ada kontainer yang berserak (misalnya posisi 0 kosong, posisi 1 ada kontainer, posisi 2 kosong), kontainer kedua akan ditumpuk secara paksa ke slot 1, menimpa kontainer yang sudah ada.
- **Rekomendasi Perbaikan:**
  Cari slot kosong secara dinamis untuk masing-masing kontainer yang akan di-discharge.

---

### [BUG-SIM-03] Stale Closure pada `fetchArenaData`: Nilai `port` Masih String Kosong `""`
- **File:** `src/pages/Simulation.jsx` (L452-487, L585)
- **Tingkat Urgensi:** HIGH
- **Penjelasan Masalah:**
  Di dalam `fetchArenaData`:
  ```javascript
  const receivesFrom = Object.entries(swapConfig).find(([from, to]) => to === port)?.[0] || "Unknown";
  const sendsTo = swapConfig[port] || "Unknown";
  ```
  Pada saat pertama kali dieksekusi, nilai `port` dari state masih `""` (string kosong). Nilai `port` yang valid baru di-set dari respons server di baris 585 (`setPort(shipBayData.port)`).
- **Dampak:** Informasi port pengirim (`receivesFrom`) dan penerima (`sendsTo`) selalu gagal terbaca dan bernilai `"Unknown"` pada inisialisasi awal simulasi.
- **Rekomendasi Perbaikan:**
  Gunakan langsung `shipBayData.port` dari objek response data, bukan membaca state `port` yang belum ter-update:
  ```javascript
  const currentPortName = shipBayData.port || port;
  const receivesFrom = Object.entries(swapConfig).find(([from, to]) => to === currentPortName)?.[0] || "Unknown";
  const sendsTo = swapConfig[currentPortName] || "Unknown";
  ```

---

### [BUG-SIM-04] Premature Flag `isLimitExceeded` pada Inisialisasi Kartu
- **File:** `src/pages/Simulation.jsx` (L675-684)
- **Tingkat Urgensi:** MEDIUM
- **Penjelasan Masalah:**
  ```javascript
  useEffect(() => {
    if (salesCallCards.length === 0) {
      setIsLimitExceeded(true);
      setCurrentCardIndex(0);
    }
  }, [salesCallCards, currentCardIndex]);
  ```
  State `salesCallCards` diinisialisasi sebagai array kosong `[]`. Pada render pertama, efek ini langsung tereksekusi dan mengeset `isLimitExceeded = true` sebelum kartu selesai dimuat dari backend.
- **Dampak:** Kartu langsung terkunci dengan pesan "Card limit reached for this round!" jika terdapat jeda/delay jaringan saat memuat kartu.
- **Rekomendasi Perbaikan:**
  Hanya ubah `isLimitExceeded` jika proses pengambilan kartu telah selesai (`!isLoading`) atau setelah interaksi reject/accept dilakukan.

---

### [BUG-SIM-05] Perhitungan Kapasitas Menggunakan Nilai Stale `pointG` di `CapacityUptake.jsx`
- **File:** `src/components/simulations/capacity_uptake/CapacityUptake.jsx` (L258-261)
- **Tingkat Urgensi:** HIGH
- **Penjelasan Masalah:**
  Di dalam fungsi `fetchCapacityData`:
  ```javascript
  setCapacityData(data);
  setMaxCapacity(...);
  ...
  setCapacityStatus({
    dry: pointG.dry - acceptedDryContainers,
    reefer: pointG.reefer - acceptedReeferContainers,
    total: pointG.total - (acceptedDryContainers + acceptedReeferContainers),
  });
  ```
  `pointG` adalah nilai `useMemo` yang bergantung pada state `capacityData` dan `maxCapacity`. State setter React bersifat asynchronous dan tidak mengubah nilai `pointG` pada frame eksekusi yang sama. Akibatnya, `pointG` yang dipakai adalah nilai dari render sebelumnya (atau nilai awal 0).
- **Dampak:** Status sisa kapasitas kapal yang ditampilkan kepada pemain salah dan tidak sinkron dengan data yang baru diambil.
- **Rekomendasi Perbaikan:**
  Hitung `pointG` langsung menggunakan variabel lokal `data` di dalam fungsi, atau pindahkan perhitungan `setCapacityStatus` ke dalam `useEffect` terpisah yang mengamati perubahan `pointG`.

---

### [BUG-SIM-06] Potensi White Screen Crash pada Perhitungan `unfulfilledSummary` di `ShipDock.jsx`
- **File:** `src/components/simulations/stowages/ShipDock.jsx` (L183-205)
- **Tingkat Urgensi:** HIGH
- **Penjelasan Masalah:**
  ```javascript
  Object.keys(unfulfilledContainers).forEach((cardId) => {
    const cardContainers = unfulfilledContainers[cardId];
    Object.keys(cardContainers).forEach((position) => { ... });
  });
  ```
  Jika salah satu `cardContainers` bernilai `null` atau `undefined`, pemanggilan `Object.keys(cardContainers)` langsung melempar unhandled `TypeError: Cannot convert undefined or null to object`.
- **Dampak:** Seluruh komponen visualisasi ShipDock mengalami crash (layar putih/blank) saat simulasi berlangsung.
- **Rekomendasi Perbaikan:**
  Tambahkan validasi sebelum memproses:
  ```javascript
  if (cardContainers && typeof cardContainers === "object") {
    Object.keys(cardContainers).forEach(...);
  }
  ```

---

### [BUG-SIM-07] Performance Degration Parah Akibat Event Listener Global `mousemove`
- **File:** `src/components/simulations/stowages/ShipBay.jsx` (L96-101) & `ShipDock.jsx` (L109-119)
- **Tingkat Urgensi:** MEDIUM
- **Penjelasan Masalah:**
  Terdapat event listener global pada `document`:
  ```javascript
  const handleMouseMove = (e) => {
    setMousePosition({ x: e.clientX, y: e.clientY });
  };
  document.addEventListener("mousemove", handleMouseMove);
  ```
  Setiap pergerakan mouse (puluhan kali per detik) memicu update state `setMousePosition`, yang menyebabkan komponen `ShipBay` dan `ShipDock` me-render ulang seluruh grid sel (puluhan DroppableCell) secara berulang-ulang tanpa throttling/debouncing.
- **Dampak:** Animasi drag and drop terasa patah-patah (stuttering/lagging parah), terutama pada perangkat berspesifikasi rendah/menengah.
- **Rekomendasi Perbaikan:**
  Hapus listener `mousemove` global ini atau pindahkan tracking posisi hover hanya pada saat kontainer tertentu di-hover, atau gunakan ref tanpa memicu state re-render.

---

### [BUG-SIM-08] Redundant Network Fetch Saat Memilih Tab Minggu di `WeeklyPerformance.jsx`
- **File:** `src/components/simulations/weekly_performance/WeeklyPerformance.jsx` (L35-40, L46-54)
- **Tingkat Urgensi:** LOW / MEDIUM
- **Penjelasan Masalah:**
  `selectedWeek` dimasukkan ke dalam dependency array `useEffect` yang memanggil `fetchAllWeeksData()`. Padahal `fetchAllWeeksData()` mengambil data SEMUA minggu sekaligus dan menyimpannya di `weeklyData`.
  Di baris 46-54 sudah ada `useEffect` lain yang melakukan filter lokal dari `weeklyData`.
- **Dampak:** Setiap kali user mengklik tab minggu 1, 2, 3, dst., aplikasi mengirim request ulang ke server dan memunculkan spinner loading, padahal data lokal sudah tersedia.
- **Rekomendasi Perbaikan:**
  Keluarkan `selectedWeek` dari dependency array efek pemanggilan `fetchAllWeeksData()`.

---

## 3. Realtime WebSockets & Synchronization

---

### [BUG-WS-01] Pemanggilan `socket.disconnect()` pada `connect_error` Membatalkan Reconnect Loop
- **File:** `src/axios/axios.js` (L30-33)
- **Tingkat Urgensi:** HIGH
- **Penjelasan Masalah:**
  ```javascript
  socket.on("connect_error", (error) => {
    console.error("Socket connection error:", error);
    socket.disconnect(); // <-- MEMATIKAN FITUR RECONNECT
  });
  ```
  Meskipun konfigurasi socket menentukan `reconnectionAttempts: 5`, pemanggilan eksplisit `socket.disconnect()` saat terjadi kegagalan koneksi pertama langsung memutus dan menghentikan seluruh mekanisme auto-reconnect Socket.io.
- **Dampak:** Jika koneksi websocket terganggu sesaat atau server websocket baru di-restart, klien tidak akan pernah mencoba terhubung kembali secara otomatis.
- **Rekomendasi Perbaikan:**
  Hapus pemanggilan `socket.disconnect()` di dalam handler `connect_error`.

---

### [BUG-WS-02] Type Mismatch Perbandingan Strict `user.is_admin === false` di `Room.jsx`
- **File:** `src/pages/Room.jsx` (L131-135)
- **Tingkat Urgensi:** CRITICAL
- **Penjelasan Masalah:**
  ```javascript
  socket.on("start_simulation", ({ roomId: receivedRoomId }) => {
    if (receivedRoomId === roomId && user.is_admin === false) {
      navigate(`/simulation/${roomId}`);
    }
  });
  ```
  Backend Laravel/MySQL sering kali mengembalikan kolom boolean tinyint sebagai integer `0` (atau string `"0"`). Di JavaScript: `0 === false` bernilai `false`.
  Selain itu, jika `user` bernilai `null` saat event diterima, baris ini akan melempar `TypeError: Cannot read properties of null (reading 'is_admin')`.
- **Dampak:** Peserta simulasi (mahasiswa) tidak otomatis dialihkan ke halaman `/simulation/:roomId` ketika Admin memulai simulasi di ruang tunggu (waiting room).
- **Rekomendasi Perbaikan:**
  Gunakan evaluasi falsy yang aman:
  ```javascript
  if (receivedRoomId === roomId && user && !user.is_admin) {
    navigate(`/simulation/${roomId}`);
  }
  ```

---

### [BUG-WS-03] Uncleaned Timer Interval pada Event `swap_bays` di `Simulation.jsx`
- **File:** `src/pages/Simulation.jsx` (L296-305)
- **Tingkat Urgensi:** MEDIUM
- **Penjelasan Masalah:**
  Variabel `countdownInterval` dibuat di dalam handler socket `swap_bays` menggunakan `setInterval`, namun referensinya tidak disimpan di dalam ref atau dibersihkan saat komponen di-unmount.
- **Dampak:** Jika user meninggalkan halaman simulasi sebelum hitungan mundur 10 detik selesai, timer tetap berjalan dan memicu `handleSwapProcess()` pada unmounted component (potensi memory leak dan React state update on unmounted component error).
- **Rekomendasi Perbaikan:**
  Simpan timer interval di dalam `useRef` dan bersihkan di dalam cleanup function `useEffect`.

---

## 4. Admin & Sales Call Cards Management

---

### [BUG-CARD-01] 401 Unauthorized Permanen Saat Pembuatan Kartu Manual (`ManualGeneratePanel.jsx`)
- **File:** `src/components/cards/configuration/ManualGeneratePanel.jsx` (L132-141)
- **Tingkat Urgensi:** CRITICAL
- **Penjelasan Masalah:**
  ```javascript
  const cardResponse = await api.post("/cards", {
    id: manualCardForm.id,
    deck_id: deckId,
    priority: manualCardForm.priority,
    ...
  });
  ```
  Pemanggilan API tidak menyertakan header `Authorization: Bearer ${token}`. Sementara itu di backend (`routes/api.php` baris 81):
  ```php
  Route::post('/cards', [CardController::class, 'store'])->middleware(['auth:sanctum', 'admin']);
  ```
- **Dampak:** Admin tidak bisa membuat kartu secara manual. Form selalu gagal submit dengan error 401 Unauthorized.
- **Rekomendasi Perbaikan:**
  Sertakan header token:
  ```javascript
  await api.post("/cards", payload, {
    headers: { Authorization: `Bearer ${token}` }
  });
  ```

---

### [BUG-CARD-02] 401 Unauthorized Permanen Saat Mengedit Kartu di `EditCardModal.jsx`
- **File:** `src/components/cards/preview/EditCardModal.jsx` (L78)
- **Tingkat Urgensi:** CRITICAL
- **Penjelasan Masalah:**
  ```javascript
  await api.put(`/cards/${card.id}`, { ...formData, deck_id: card.deck_id });
  ```
  Tidak menyertakan header otentikasi. Komponen ini bahkan sama sekali tidak mengimpor `AppContext` atau mengambil variabel `token`.
  Terdapat juga kesalahan ketik (typo) di baris 10: `showWarrning` (dua huruf 'r').
- **Dampak:** Fitur Edit Kartu pada Card Preview tidak berfungsi dan selalu ditolak backend dengan error 401 Unauthorized.
- **Rekomendasi Perbaikan:**
  Ambil `token` dari `AppContext` dan kirimkan pada header request `api.put`. Perbaiki typo `showWarrning` menjadi `showWarning`.

---

### [BUG-CARD-03] 401 Unauthorized Permanen Saat Menghapus Kartu di `CardsPreviewPanel.jsx`
- **File:** `src/components/cards/preview/CardsPreviewPanel.jsx` (L34-36)
- **Tingkat Urgensi:** CRITICAL
- **Penjelasan Masalah:**
  ```javascript
  await api.delete(`/cards/${cardToDelete.id}`, {
    data: { deck_id: cardToDelete.deck_id },
  });
  ```
  Request DELETE ke `/cards/{id}` tidak menyertakan Authorization header, dan komponen tidak mengimpor `token`. Rute backend mewajibkan middleware `auth:sanctum` dan `admin`.
- **Dampak:** Fitur hapus kartu individual selalu gagal dengan status 401.
- **Rekomendasi Perbaikan:**
  Ambil `token` dari `AppContext` dan masukkan ke dalam header config `api.delete`.

---

### [BUG-CARD-04] Manual Header `multipart/form-data` Merusak Upload File Excel
- **File:** `src/components/cards/configuration/FileGeneratePanel.jsx` (L229-230)
- **Tingkat Urgensi:** HIGH
- **Penjelasan Masalah:**
  ```javascript
  headers: {
    Authorization: `Bearer ${token}`,
    "Content-Type": "multipart/form-data",
  }
  ```
  Saat mengirim `FormData` melalui Axios, menetapkan `Content-Type: multipart/form-data` secara manual akan menghapus informasi multipart **boundary** yang dibuat otomatis oleh browser (misal: `boundary=----WebKitFormBoundary...`).
- **Dampak:** Server Laravel gagal mem-parsing request upload Excel karena boundary MIME hilang, menghasilkan error validasi `"The file field is required"` atau upload gagal.
- **Rekomendasi Perbaikan:**
  Hapus header `"Content-Type": "multipart/form-data"` dan biarkan Axios/browser mengaturnya secara otomatis bersama boundary-nya.

---

### [BUG-CARD-05] Mutasi Langsung Objek State di `AutoGeneratePanel.jsx`
- **File:** `src/components/cards/configuration/AutoGeneratePanel.jsx` (L42)
- **Tingkat Urgensi:** MEDIUM
- **Penjelasan Masalah:**
  ```javascript
  generateFormData.ports = portSet.size;
  ```
  `generateFormData` adalah state milik parent component (`AdminCreateCards.jsx`). Kode melakukan mutasi properti objek secara langsung (direct mutation) tanpa memanggil setter/handler.
- **Dampak:** Melanggar prinsip immutability React; re-render tidak terpicu dan dapat menyebabkan nilai form tidak sinkron dengan tampilan UI.
- **Rekomendasi Perbaikan:**
  Gunakan fungsi handler resmi `handleGenerateChange` yang telah di-pass sebagai props.

---

### [BUG-CARD-06] Potensi Crash Saat `price_data` Kosong di `MarketIntelligencePanel.jsx`
- **File:** `src/components/cards/market_intelligence/MarketIntelligencePanel.jsx` (L61)
- **Tingkat Urgensi:** HIGH
- **Penjelasan Masalah:**
  ```javascript
  Object.keys(marketIntelligenceData.price_data).forEach((key) => { ... });
  ```
  Jika response `marketIntelligenceData` memiliki `price_data` bernilai `null` atau `undefined`, pemanggilan `Object.keys` langsung melempar unhandled `TypeError`.
  Selain itu di baris 70, `setPenalties({})` menghapus struktur data default sehingga pembacaan properti seperti `penalties.dry_committed` di child panel bernilai `undefined`.
- **Dampak:** Tab Market Intelligence mengalami crash saat deck yang dipilih belum memiliki data harga.
- **Rekomendasi Perbaikan:**
  Gunakan optional chaining dan fallback object:
  ```javascript
  Object.keys(marketIntelligenceData?.price_data || {}).forEach(...);
  ```

---

## 5. Room & Ship Layout Management

---

### [BUG-ROOM-01] Infinite Render Loop pada `EditRoomModal.jsx`
- **File:** `src/components/admins/home/EditRoomModal.jsx` (L27-68)
- **Tingkat Urgensi:** HIGH
- **Penjelasan Masalah:**
  `useEffect` mengamati dependency:
  `[editingRoom?.deck, editingRoom?.swap_config, editingRoom?.dock_warehouse_costs, showEditModal]`
  Di dalam efek tersebut:
  ```javascript
  setEditingRoom((prev) => ({
    ...prev,
    dock_warehouse_costs: costs,
  }));
  ```
  Setiap kali `setEditingRoom` dipanggil, referensi objek `dock_warehouse_costs` berubah (objek baru). Pada render berikutnya, React mendeteksi perubahan dependency dan menjalankan `useEffect` lagi, memicu loop tak hingga (infinite re-render).
- **Dampak:** Tab browser mengalami freezing/lag drastis saat admin membuka modal edit ruangan.
- **Rekomendasi Perbaikan:**
  Hindari mengamati `editingRoom?.dock_warehouse_costs` sebagai dependency objek mentah, atau bandingkan nilai dengan deep equality/JSON stringify sebelum mengupdate state.

---

### [BUG-ROOM-02] Crash Tanpa Error Handling yang Aman di `CreateRoomForm.jsx`
- **File:** `src/components/admins/home/CreateRoomForm.jsx` (L155-156)
- **Tingkat Urgensi:** MEDIUM
- **Penjelasan Masalah:**
  Di dalam `onError`:
  ```javascript
  setErrors(error.response.data.errors || {});
  showError(error.response.data.message || "Failed to create room");
  ```
  Jika request gagal akibat kendala jaringan (koneksi terputus atau timeout), `error.response` bernilai `undefined`. Akses ke `error.response.data` melempar unhandled TypeError yang membuat aplikasi crash.
- **Dampak:** Notifikasi error tidak muncul dan aplikasi berhenti berfungsi saat server tidak dapat dijangkau.
- **Rekomendasi Perbaikan:**
  Gunakan optional chaining:
  ```javascript
  setErrors(error.response?.data?.errors || {});
  showError(error.response?.data?.message || "Failed to create room");
  ```

---

### [BUG-ROOM-03] Strict Equality Type Mismatch pada Pencarian Deck
- **File:** `src/components/admins/home/CreateRoomForm.jsx` (L200)
- **Tingkat Urgensi:** MEDIUM
- **Penjelasan Masalah:**
  ```javascript
  setSelectedDeck(decks.find((deck) => deck.id === deckId));
  ```
  `deckId` yang didapat dari `e.target.value` bertipe string (misal `"1"`), sedangkan `deck.id` dari database bertipe integer (`1`). Karena menggunakan `===`, pencarian selalu gagal dan menghasilkan `undefined`.
- **Dampak:** State `selectedDeck` tetap `null`, menyebabkan preview deck tidak dapat ditampilkan.
- **Rekomendasi Perbaikan:**
  Gunakan perbandingan non-strict atau konversi tipe data:
  ```javascript
  setSelectedDeck(decks.find((deck) => String(deck.id) === String(deckId)));
  ```

---

### [BUG-ROOM-04] Super Admin Dilarang Menghapus Room Buatan Admin Lain
- **File:** `src/pages/Admin/AdminHome.jsx` (L188-191)
- **Tingkat Urgensi:** MEDIUM
- **Penjelasan Masalah:**
  ```javascript
  if (room.admin_id !== user.id) {
    showError("You can only delete rooms that you created");
    return;
  }
  ```
  Pengecekan frontend membatasi penghapusan ruangan hanya jika pembuatnya sama persis dengan `user.id`. Pengecekan ini tidak memeriksa apakah pengguna yang sedang login memiliki hak akses Super Admin (`user.is_super_admin`).
- **Dampak:** Super Admin tidak dapat membersihkan atau menghapus ruangan yang dibuat oleh admin bawahannya.
- **Rekomendasi Perbaikan:**
  Perbolehkan penghapusan jika user adalah Super Admin:
  ```javascript
  if (room.admin_id !== user.id && !user.is_super_admin) { ... }
  ```

---

## 6. Inkompatibilitas Library (TanStack Query v5 & Dependency)

---

### [BUG-LIB-01] Seluruh Query Invalidation Gagal Akibat Syntax Legacy v4 pada TanStack Query v5
- **File:** Hampir seluruh halaman Admin & Komponen:
  - `AdminHome.jsx` (L92, L133, L165)
  - `CreateRoomForm.jsx` (L148)
  - `AdminCreateCards.jsx` (L100, L122)
  - `AdminCreateLayouts.jsx` (L87, L113, L140)
  - `AdminCreateUser.jsx` (L115, L150)
  - `AdminDecks.jsx` (L54, L80)
  - `MarketIntelligencePanel.jsx` (L88, L110)
  - `PortLegendSimulation.jsx` (L121)
  - `PortOrderAlert.jsx` (L53)
  - `Room.jsx` (L302, L366)
- **Tingkat Urgensi:** HIGH
- **Penjelasan Masalah:**
  `package.json` menggunakan `@tanstack/react-query: ^5.70.0`.
  Pada TanStack Query versi 5, pemanggilan `queryClient.invalidateQueries(["rooms"])` sudah TIDAK DIDUKUNG dan dihilangkan. Signature resmi yang diwajibkan adalah objek:
  ```javascript
  queryClient.invalidateQueries({ queryKey: ["rooms"] });
  ```
- **Dampak:** Cache tidak pernah di-invalidate setelah operasi create, update, atau delete berhasil dilakukan. Tampilan UI tidak diperbarui secara otomatis dan mengharuskan refresh browser manual.
- **Rekomendasi Perbaikan:**
  Ubah seluruh pemanggilan `invalidateQueries` menjadi format objek `{ queryKey: [...] }`.

---

### [BUG-LIB-02] Opsi `onError` pada `useQuery` Tidak Pernah Dijalankan
- **File:**
  - `src/pages/Admin/AdminCreateAdmin.jsx` (L79)
  - `src/pages/Admin/AdminCreateCards.jsx` (L63)
  - `src/pages/Admin/AdminCreateLayouts.jsx` (L65)
  - `src/pages/Admin/AdminCreateUser.jsx` (L79)
- **Tingkat Urgensi:** MEDIUM
- **Penjelasan Masalah:**
  Di TanStack Query v5, callback `onError`, `onSuccess`, dan `onSettled` telah DIHAPUS dari `useQuery`. Opsi ini hanya berlaku pada `useMutation` atau `queryCache` global.
- **Dampak:** Toast error `showError("Failed to fetch ...")` yang ditaruh di dalam opsi `onError` pada `useQuery` tidak pernah dieksekusi saat fetch data gagal.
- **Rekomendasi Perbaikan:**
  Gunakan penanganan error berbasis state (`isError` dan `error`) di dalam komponen atau tangani melalui `QueryCache` di konfigurasi `QueryClient`.

---

### [BUG-LIB-03] Mismatched Query Key Invalidation di `AdminCreateAdmin.jsx`
- **File:** `src/pages/Admin/AdminCreateAdmin.jsx` (L57, L118, L151)
- **Tingkat Urgensi:** HIGH
- **Penjelasan Masalah:**
  Query utama mengambil data dengan key:
  ```javascript
  queryKey: ["users", { isAdmin: true }]
  ```
  Namun setelah create, update, atau delete admin, mutasi memanggil:
  ```javascript
  queryClient.invalidateQueries(["admins"]); // Key tidak cocok!
  ```
- **Dampak:** Daftar admin tidak pernah melakukan auto-refetch setelah admin baru ditambahkan, diedit, atau dihapus.
- **Rekomendasi Perbaikan:**
  Samakan queryKey invalidasi:
  ```javascript
  queryClient.invalidateQueries({ queryKey: ["users", { isAdmin: true }] });
  ```

---

### [BUG-LIB-04] Dependency `react-responsive` Hilang di `DashboardLayout.jsx`
- **File:** `src/components/DashboardLayout.jsx` (L2)
- **Tingkat Urgensi:** HIGH
- **Penjelasan Masalah:**
  File ini mengimpor:
  ```javascript
  import { useMediaQuery } from "react-responsive";
  ```
  Namun di `package.json`, paket `react-responsive` TIDAK TERDAFTAR di dalam `dependencies` maupun `devDependencies`.
- **Dampak:** Meskipun saat ini `DashboardLayout` belum dipakai langsung, jika komponen ini dipanggil di rute mana pun, Vite akan gagal build dengan error: `Failed to resolve import "react-responsive"`.
- **Rekomendasi Perbaikan:**
  Instal paket `npm install react-responsive` atau hapus komponen jika sudah digantikan oleh layout lain.

---

## 7. File Sampah (Junk), Dead Code & Performa

---

### [BUG-PERF-01] File Duplikat Tertinggal di Production Source
- **File:** `src/components/simulations/stowages/FinancialSummaryModal copy.jsx`
- **Tingkat Urgensi:** LOW
- **Penjelasan Masalah:**
  Terdapat file salinan sebesar 38 KB dengan nama `FinancialSummaryModal copy.jsx` yang tertinggal di folder komponen dan tidak diimpor di mana pun.
- **Dampak:** Memperbesar ukuran repositori dan membingungkan developer saat melakukan maintenance kode.
- **Rekomendasi Perbaikan:**
  Hapus file `FinancialSummaryModal copy.jsx`.

---

### [BUG-PERF-02] Komponen Yatim / Dead Code yang Tidak Pernah Dipakai
- **File:**
  1. `src/pages/Admin/ShipLayout3D.jsx` (Visualisasi Three.js 453 baris kode)
  2. `src/pages/Admin/Stevedoring.jsx` (Edukasi stevedoring)
  3. `src/components/DashboardLayout.jsx`
- **Tingkat Urgensi:** LOW
- **Penjelasan Masalah:**
  Komponen-komponen di atas tidak memiliki tautan rute di `App.jsx` dan tidak pernah diimpor oleh komponen lain di seluruh proyek.
- **Dampak:** Menambah bundle size dan beban pemeliharaan codebase.
- **Rekomendasi Perbaikan:**
  Sambungkan ke sistem rute aplikasi jika fitur ini memang direncanakan, atau arsipkan file tersebut.

---

### [BUG-PERF-03] Potensi Unhandled DOM Exception di `LandingPage.jsx`
- **File:** `src/pages/LandingPage.jsx` (L8-18)
- **Tingkat Urgensi:** LOW / MEDIUM
- **Penjelasan Masalah:**
  ```javascript
  const createParticle = () => {
    const particle = document.createElement("div");
    particle.className = "particle";
    particle.style.left = Math.random() * 85 + "vw";
    document.querySelector(".particle-container").appendChild(particle);
    setTimeout(() => particle.remove(), 5000);
  };
  ```
  Jika pengguna menekan tombol "Log in" segera setelah membuka landing page, komponen di-unmount sehingga `document.querySelector(".particle-container")` bernilai `null`. Pemanggilan `.appendChild()` pada `null` melempar unhandled TypeError di console.
- **Dampak:** Error runtime di background console browser.
- **Rekomendasi Perbaikan:**
  Gunakan `useRef` untuk menampung container partikel dan pastikan ref valid sebelum melakukan `appendChild`.

---

### [BUG-PERF-04] Delay Tiruan (Artificial Timeout) Memperlambat UX Aplikasi
- **File:**
  - `src/pages/Login.jsx` (L32): `await new Promise(r => setTimeout(r, 2000));`
  - `src/pages/User/UserHome.jsx` (L56): `await new Promise(r => setTimeout(r, 4000));`
  - `src/pages/Admin/AdminHome.jsx` (L115, L157): Delay 2000ms pada delete & edit room
  - `src/components/admins/home/CreateRoomForm.jsx` (L140): Delay 2000ms saat create room
  - `src/pages/Admin/AdminCreateAdmin.jsx` (L92): Delay 1000ms
  - `src/pages/Admin/AdminCreateLayouts.jsx` (L74, L100): Delay 1000ms
- **Tingkat Urgensi:** LOW / MEDIUM
- **Penjelasan Masalah:**
  Terdapat `setTimeout` tiruan berdurasi 1 hingga 4 detik di hampir setiap aksi form sebelum request API sesungguhnya dikirimkan.
- **Dampak:** Pengalaman pengguna (UX) menjadi sangat lambat dan respons sistem terasa tidak responsif.
- **Rekomendasi Perbaikan:**
  Hapus seluruh delay buatan tersebut dan biarkan request berjalan sesuai kecepatan jaringan yang sebenarnya.

---

## RINGKASAN PRIORITAS PERBAIKAN FRONT END 
| No | ID Bug | Modul / Komponen | Tingkat Urgensi | Prioritas Tindakan |
|---|---|---|---|---|
| 1 | BUG-SIM-01 | `Simulation.jsx` (Discharge All) | CRITICAL | Segera perbaiki (Pemain tidak bisa main ke Sec 2) |
| 2 | BUG-CARD-01 | `ManualGeneratePanel.jsx` | CRITICAL | Segera perbaiki (Missing Auth Token -> 401) |
| 3 | BUG-CARD-02 | `EditCardModal.jsx` | CRITICAL | Segera perbaiki (Missing Auth Token -> 401) |
| 4 | BUG-CARD-03 | `CardsPreviewPanel.jsx` | CRITICAL | Segera perbaiki (Missing Auth Token -> 401) |
| 5 | BUG-WS-02 | `Room.jsx` (`start_simulation`) | CRITICAL | Segera perbaiki (Mahasiswa gagal redirect ke game) |
| 6 | BUG-AUTH-01 | `AppContext.jsx` / `App.jsx` | CRITICAL | Segera perbaiki (Refresh page melempar ke login) |
| 7 | BUG-AUTH-02 | `App.jsx` (RBAC) | HIGH | Lindungi rute admin dari akses user biasa |
| 8 | BUG-AUTH-03 | `AdminNavbar.jsx` / `UserNavbar.jsx` | HIGH | Ganti `setUser({})` dengan `setUser(null)` |
| 9 | BUG-AUTH-05 | `EditRoomModal.jsx` | HIGH | Ganti `localStorage` ke `sessionStorage` |
| 10 | BUG-LIB-01 | Global Admin Components | HIGH | Ubah `invalidateQueries([...])` ke format v5 `{ queryKey: [...] }` |
| 11 | BUG-SIM-03 | `Simulation.jsx` (`port` stale) | HIGH | Gunakan `shipBayData.port` langsung |
| 12 | BUG-SIM-05 | `CapacityUptake.jsx` | HIGH | Sinkronkan kalkulasi kapasitas agar tidak stale |
| 13 | BUG-SIM-06 | `ShipDock.jsx` (unfulfilled) | HIGH | Berikan validasi objek sebelum looping |
| 14 | BUG-CARD-04 | `FileGeneratePanel.jsx` | HIGH | Hapus header manual `Content-Type: multipart/form-data` |
| 15 | BUG-ROOM-01 | `EditRoomModal.jsx` | HIGH | Hapus dependency objek yang memicu infinite loop |
| 16 | BUG-SIM-07 | `ShipBay.jsx` / `ShipDock.jsx` | MEDIUM | Hapus listener `mousemove` global untuk hilangkan lag |
| 17 | BUG-PERF-04 | Berbagai Form Pages | MEDIUM | Hapus `setTimeout` artificial delay 1-4 detik |
| 18 | BUG-PERF-01 | `FinancialSummaryModal copy.jsx` | LOW | Hapus file duplikat |

---

# BAGIAN 2: AUDIT BACKEND (blc-shipping-backend)

Dokumen ini menyajikan hasil audit teknis mendalam terhadap sisi server Laravel (`blc-shipping-backend`). Ditemukan berbagai kerentanan keamanan kritis (*critical security vulnerabilities*), kebocoran kredensial admin dan user secara publik, kegagalan logika bisnis multiplayer (*cross-player data corruption*), operasi penghapusan data sebelum validasi (*unrecoverable data loss*), *dead endpoints* akibat kesalahan middleware, kalkulasi finansial ganda (*double penalty deduction*), serta serialisasi ganda (*double JSON encoding*).

---

## 1. Keamanan, Autentikasi & Otorisasi (Security & Access Control)

---

### [BUG-BE-SEC-01] Endpoint Publik `GET /api/users` Membocorkan Password Plaintext Seluruh User & Administrator
- **File:** `routes/api.php` (L39) & `app/Http/Controllers/UserController.php` (L275-291)
- **Tingkat Urgensi:** CRITICAL (SECURITY VULNERABILITY)
- **Penjelasan Masalah:**
  Pada file routing `routes/api.php`:
  ```php
  Route::get('/users', [UserController::class, 'getUsers']);
  ```
  Endpoint ini diletakkan tanpa middleware `auth:sanctum` maupun pengecekan hak akses admin.
  Pada controller `UserController.php`:
  ```php
  public function getUsers(Request $request)
  {
      $users = User::all()->map(function ($user) {
          return [
              'id' => $user->id,
              'name' => $user->name,
              'is_admin' => $user->is_admin,
              // ...
              'password_plain' => $user->password_plain
          ];
      });
      return response()->json($users);
  }
  ```
  Model `User.php` memiliki atribut accessor `password_plain` yang mendekripsi password dari database menggunakan `Crypt::decryptString()`. Akibatnya, `UserController` mendekripsi seluruh password pengguna dan menyajikannya secara terbuka dalam format JSON.
- **Dampak:** Siapapun di internet (tamu tanpa login / attacker) cukup mengirimkan HTTP request `GET /api/users` ke server backend untuk mengunduh daftar lengkap semua user dan akun administrator beserta password teks aslinya (*plaintext*). Seluruh sistem dan server database dapat diambil alih seketika (*full privilege compromise*).
- **Rekomendasi Perbaikan:**
  1. Hapus pengembalian atribut `password_plain` dari response JSON di seluruh method `UserController`.
  2. Lindungi rute `/users` dengan middleware `['auth:sanctum', 'admin']`.
  3. Hapus kolom `password_plain` dari skema database dan model `User.php` secara permanen; simpan hanya hash password satu arah (`bcrypt` / `argon2id`).

---

### [BUG-BE-SEC-02] Kesalahan Sintaks Middleware `auth:sanctum, user.ownership` & Parameter `{user}` Melumpuhkan Proteksi Otorisasi
- **File:** `routes/api.php` (L139-141) & `app/Http/Middleware/UserOwnershipMiddleware.php` (L24-34)
- **Tingkat Urgensi:** CRITICAL
- **Penjelasan Masalah:**
  Terdapat dua kesalahan arsitektur mendasar yang saling meniadakan kontrol otorisasi pengguna:
  1. **Kesalahan Penulisan String Middleware di Routes:**
     ```php
     Route::post('/rooms/{room}/ship-bays/{user}/moves', [ShipBayController::class, 'incrementMoves'])
         ->middleware('auth:sanctum, user.ownership');
     Route::post('/rooms/{room}/ship-bays/{user}/cards', [ShipBayController::class, 'incrementCards'])
         ->middleware('auth:sanctum, user.ownership');
     ```
     Di Laravel, string `'auth:sanctum, user.ownership'` dibaca sebagai middleware `auth` dengan dua argumen guard: `sanctum` dan ` user.ownership`. Akibatnya, middleware custom `UserOwnershipMiddleware` **sama sekali tidak dieksekusi** pada kedua route krusial ini!
  2. **Bypass Otorisasi Akibat Perbedaan Nama Parameter Rute:**
     Bahkan pada rute yang menggunakan array sintaks benar `->middleware(['auth:sanctum', 'user.ownership'])` (seperti baris 139):
     Di `UserOwnershipMiddleware.php`:
     ```php
     $requestUserId = $request->input('user_id');
     if (!$requestUserId && $request->route('userId')) {
         $requestUserId = $request->route('userId');
     }
     if (!$requestUserId) {
         return $next($request); // <-- BYPASS TOTAL!
     }
     ```
     Rute didefinisikan dengan parameter `{user}` (`/ship-bays/{user}/...`), bukan `{userId}`. Sehingga `$request->route('userId')` selalu mengembalikan `null`. Karena `$requestUserId` bernilai `null`, middleware langsung meloloskan request (`return $next($request);`) tanpa memvalidasi apakah user yang login berhak mengubah ship bay tersebut!
- **Dampak:** Setiap peserta simulasi dapat mengirim request HTTP untuk memanipulasi moves, section, atau kartu milik peserta lain di dalam ruangan yang sama tanpa terdeteksi atau terblokir.
- **Rekomendasi Perbaikan:**
  1. Ubah middleware menjadi array: `->middleware(['auth:sanctum', 'user.ownership'])`.
  2. Di `UserOwnershipMiddleware.php`, periksa parameter `{user}`:
     ```php
     $routeUser = $request->route('user') ?? $request->route('userId');
     $requestUserId = $request->input('user_id') ?? (is_object($routeUser) ? $routeUser->id : $routeUser);
     if (!$requestUserId) {
         return response()->json(['message' => 'User context is required'], 400);
     }
     ```

---

### [BUG-BE-SEC-03] Endpoint Pemeliharaan `GET /api/clear-cache` Terbuka Tanpa Autentikasi & Rate Limiting
- **File:** `routes/api.php` (L31-37)
- **Tingkat Urgensi:** MEDIUM / HIGH
- **Penjelasan Masalah:**
  ```php
  Route::get('/clear-cache', function () {
      Artisan::call('cache:clear');
      Artisan::call('route:clear');
      Artisan::call('config:clear');
      Artisan::call('view:clear');
      return "Cache is cleared";
  });
  ```
  Endpoint ini dapat dieksekusi oleh siapa saja di publik tanpa proteksi token atau batasan frekuensi request.
- **Dampak:** Pihak luar dapat melakukan flooding request ke endpoint ini untuk memicu *cache thrashing*, membebani I/O server Laravel secara konstan, dan memperlambat performa respons simulasi secara drastis (*Denial of Service*).
- **Rekomendasi Perbaikan:**
  Hapus endpoint ini dari environment production atau lindungi dengan middleware `['auth:sanctum', 'admin']`.

---

## 2. Routing & Middleware Issues (Dead Endpoints & Param Mismatch)

---

### [BUG-BE-ROUTE-01] Endpoint `GET /api/users/all-users` Selalu Gagal 404 Akibat `RoomAccessMiddleware`
- **File:** `routes/api.php` (L40) & `app/Http/Middleware/RoomAccessMiddleware.php` (L29-43)
- **Tingkat Urgensi:** HIGH
- **Penjelasan Masalah:**
  Di `routes/api.php`:
  ```php
  Route::get('/users/all-users', [UserController::class, 'getAllUsers'])->middleware(['auth:sanctum', 'room.access']);
  ```
  Pada `RoomAccessMiddleware.php`:
  ```php
  $routeParam = $request->route('room') ?? $request->route('roomId');
  if (!$routeParam) {
      return response()->json(['message' => 'Room not found'], 404);
  }
  ```
  Rute `/users/all-users` tidak memiliki parameter `{room}` maupun `{roomId}`. Setiap request dari non-admin yang memanggil endpoint ini akan langsung menerima respons HTTP 404 `Room not found`.
- **Dampak:** Endpoint `GET /api/users/all-users` berstatus *dead endpoint* bagi pengguna umum; request selalu ditolak dengan 404.
- **Rekomendasi Perbaikan:**
  Hapus middleware `'room.access'` dari rute `/users/all-users`. Jika endpoint ini hanya untuk admin, gunakan `['auth:sanctum', 'admin']`.

---

### [BUG-BE-ROUTE-02] Endpoint `POST /api/rooms/{room}/join` Terjebak Otorisasi `RoomAccessMiddleware`
- **File:** `routes/api.php` (L111 & L117) & `app/Http/Middleware/RoomAccessMiddleware.php` (L50-54)
- **Tingkat Urgensi:** HIGH
- **Penjelasan Masalah:**
  Rute `POST /rooms/{room}/join` dimasukkan ke dalam group middleware:
  ```php
  Route::middleware(['auth:sanctum', 'room.access'])->group(function () {
      Route::post('/rooms/{room}/join', [RoomController::class, 'joinRoom'])->middleware('auth:sanctum', 'user');
      // ...
  });
  ```
  Di dalam `RoomAccessMiddleware.php`:
  ```php
  $assignedUsers = json_decode($room->assigned_users) ?? [];
  if (!in_array($user->id, $assignedUsers)) {
      return response()->json(['message' => 'You are not assigned to this room'], 403);
  }
  ```
  Jika mahasiswa belum terdaftar di `assigned_users` dan mencoba bergabung dengan room terbuka atau mekanisme invite, `RoomAccessMiddleware` langsung menolak dengan 403 sebelum controller sempat mengevaluasi state ruangan. Selain itu, pemanggilan `json_decode($room->assigned_users)` berpotensi melempar TypeError jika `$room->assigned_users` sudah di-cast sebagai array oleh Eloquent.
- **Dampak:** Alur bergabung ke dalam ruangan simulasi rawan terblokir atau mengalami unhandled 500 error saat casting atribut bertabrakan.
- **Rekomendasi Perbaikan:**
  Pindahkan `POST /rooms/{room}/join` keluar dari grup `room.access`, dan biarkan method `joinRoom` di controller yang memvalidasi kondisi join secara independen.

---

## 3. Logika Kartu & Deck (Card, Container & Generation)

---

### [BUG-BE-CARD-01] Tipe Kontainer Pilihan Admin Ditimpa Paksa oleh Rumus Modulo 5 (`$numericId % 5 === 0`)
- **File:** `app/Http/Controllers/CardController.php` (L51-53 & L441-443)
- **Tingkat Urgensi:** HIGH
- **Penjelasan Masalah:**
  Pada method `store()`:
  ```php
  $numericId = (int) preg_replace('/\D/', '', $validated['container_id']);
  $validated['type'] = ($numericId % 5 === 0) ? 'reefer' : 'dry';
  $card = Card::create($validated);
  ```
  Dan pada method `importFromExcel()`:
  ```php
  $numericId = intval($id);
  $type = ($numericId % 5 === 0) ? 'reefer' : 'dry';
  ```
  Meskipun admin telah memilih tipe `reefer` atau `dry` di formulir pembuatan kartu, atau menentukan kolom tipe di file Excel, controller secara sepihak menimpa tipe kontainer tersebut menjadi `'reefer'` HANYA jika angka pada ID habis dibagi 5 (contoh: ID 5, 10, 15). Selain itu, dipaksa menjadi `'dry'`.
- **Dampak:** Admin tidak dapat membuat kartu reefer dengan ID seperti `CTR001` atau `CTR002`. Tipe kontainer yang muncul di simulasi tidak sesuai dengan input form admin maupun data import Excel.
- **Rekomendasi Perbaikan:**
  Gunakan input `$validated['type']` atau data kolom dari Excel:
  ```php
  $cardType = $validated['type'] ?? (($numericId % 5 === 0) ? 'reefer' : 'dry');
  ```

---

### [BUG-BE-CARD-02] Seluruh Kartu Dihapus Permanen Sebelum Validasi Berjalan pada Generate & Import Excel (Data Loss)
- **File:** `app/Http/Controllers/CardController.php` (L207-216 & L360-363)
- **Tingkat Urgensi:** HIGH / CRITICAL
- **Penjelasan Masalah:**
  Pada method `generate()`:
  ```php
  public function generate(Request $request, Deck $deck)
  {
      $this->destroyAllCardsInDeck($deck); // <-- SEMUA KARTU LAMA LANGSUNG DIHAPUS
      $validated = $request->validate([    // <-- VALIDASI FORM BARU DIJALANKAN DISINI
          'totalRevenueEachPort' => 'required|numeric',
          // ...
      ]);
  ```
  Hal yang sama terjadi pada `importFromExcel()`:
  ```php
  public function importFromExcel(Request $request, Deck $deck)
  {
      $this->destroyAllCardsInDeck($deck); // <-- KARTU LAMA DIHAPUS SEBELUM CEK FILE
      $request->validate([
          'file' => 'required|file|mimes:xlsx,xls',
      ]);
  ```
- **Dampak:** Jika admin mengunggah file spreadsheet yang korup, salah ekstensi, atau mengirim parameter generate yang tidak valid, seluruh kartu dan kontainer yang sudah ada di deck tersebut **lenyap permanen** dari database tanpa bisa dipulihkan (*unrecoverable data loss*).
- **Rekomendasi Perbaikan:**
  Jalankan validasi input di baris paling awal. Bungkus seluruh proses dalam transaksi database (`DB::transaction()`):
  ```php
  $validated = $request->validate([...]);
  DB::transaction(function () use ($deck, $validated) {
      $this->destroyAllCardsInDeck($deck);
      // Generate or import cards...
  });
  ```

---

### [BUG-BE-CARD-03] Konfigurasi Market Intelligence Tidak Pernah Terpakai Akibat Pemanggilan Relationship Method
- **File:** `app/Http/Controllers/CardController.php` (L224-228)
- **Tingkat Urgensi:** MEDIUM
- **Penjelasan Masalah:**
  ```php
  if ($useMarketIntelligence) {
      $marketIntelligence = $deck->marketIntelligence(); // <-- Mengembalikan HasOne Query Builder

      if ($marketIntelligence && !empty($marketIntelligence->price_data)) {
          $basePriceMap = $marketIntelligence->price_data;
          // ...
  ```
  Pemanggilan dengan tanda kurung `$deck->marketIntelligence()` mengembalikan instance builder `Illuminate\Database\Eloquent\Relations\HasOne`, bukan instance model `MarketIntelligence`. Builder query tidak memiliki atribut dinamis `->price_data` sehingga `$marketIntelligence->price_data` selalu `null`.
- **Dampak:** Kondisi `!empty($marketIntelligence->price_data)` selalu bernilai `false`. Konfigurasi harga Market Intelligence kustom yang diatur dosen/admin tidak pernah diterapkan; sistem selalu jatuh ke harga hardcoded default.
- **Rekomendasi Perbaikan:**
  Hapus tanda kurung untuk mengakses dynamic property model:
  ```php
  $marketIntelligence = $deck->marketIntelligence; // Mengakses instance model melalui dynamic property
  ```

---

## 4. Logika Pergerakan & Multiplayer State (ShipBay, CardTemporary, Moves)

---

### [BUG-BE-GAME-01] Cross-Player State Corruption pada `acceptCardTemporary` & `rejectCardTemporary` Akibat Tidak Ada Filter `user_id`
- **File:** `app/Http/Controllers/CardTemporaryController.php` (L69-75 & L103-109) & `app/Http/Controllers/ShipBayController.php` (L1258-1263)
- **Tingkat Urgensi:** CRITICAL
- **Penjelasan Masalah:**
  Pada tabel `card_temporaries`, setiap user memiliki salinan kartunya masing-masing (`user_id`, `room_id`, `card_id`, `deck_id`).
  Namun saat menerima atau menolak kartu di `CardTemporaryController`:
  ```php
  $cardTemporary = CardTemporary::where('card_id', $validated['card_temporary_id'])
      ->where('room_id', $validated['room_id'])
      ->first(); // <-- TIDAK ADA FILTER user_id!
  ```
  Query ini mengambil sembarang baris pertama yang cocok di database tanpa mempedulikan user mana pemiliknya.
  Diperparah di `ShipBayController.php`:
  ```php
  $cardTempResult = $cardTemporaryController->acceptCardTemporary(new Request([
      'room_id' => $roomId,
      'card_temporary_id' => $request->card_temporary_id,
      'round' => $shipBay->current_round,
      // user_id TIDAK DIKIRIMKAN!
  ]));
  ```
- **Dampak:** Ketika Pemain A menekan tombol "Accept Card", sistem justru mengubah status kartu milik Pemain B menjadi `accepted`. Kartu Pemain A tetap tidak terpenuhi (*unfulfilled*), sementara kartu lawan teracak secara misterius. Merusak integritas simulasi multiplayer.
- **Rekomendasi Perbaikan:**
  Tambahkan validasi dan filter `user_id` pada seluruh method `CardTemporaryController`:
  ```php
  $cardTemporary = CardTemporary::where('card_id', $validated['card_temporary_id'])
      ->where('room_id', $validated['room_id'])
      ->where('user_id', $validated['user_id'])
      ->first();
  ```
  Dan teruskan `$userId` saat dipanggil dari `ShipBayController`.

---

### [BUG-BE-GAME-02] Undefined Variable `$previousArena` di Method `incrementMoves`
- **File:** `app/Http/Controllers/ShipBayController.php` (L922-932)
- **Tingkat Urgensi:** MEDIUM / HIGH
- **Penjelasan Masalah:**
  ```php
  $previousContainerPositions = [];
  if (isset($previousArena['containers']) && is_array($previousArena['containers'])) {
      foreach ($previousArena['containers'] as $container) {
          $previousContainerPositions[$container['id']] = [ ... ];
      }
  }
  ```
  Variabel `$previousArena` tidak pernah dideklarasikan atau diinisialisasi sebelum baris 923 pada method `incrementMoves`.
- **Dampak:** Pengecekan `isset($previousArena['containers'])` selalu menghasilkan `false`, dan memicu peringatan PHP `Undefined variable $previousArena`. Pelacakan posisi kontainer sebelumnya gagal bekerja, sehingga kalkulasi pergerakan restowage menghasilkan data kosong.
- **Rekomendasi Perbaikan:**
  Inisialisasi `$previousArena = is_string($shipBay->arena) ? json_decode($shipBay->arena, true) : $shipBay->arena;` di awal method sebelum data arena dimutasi.

---

### [BUG-BE-GAME-03] Undefined Variable `$baySize` di `RoomController::swapBays` Merusak Stacking Kontainer pada Kapal Non-Standar
- **File:** `app/Http/Controllers/RoomController.php` (L1060-1072)
- **Tingkat Urgensi:** HIGH
- **Penjelasan Masalah:**
  Saat admin menjalankan pergantian bay (`swapBays`), sistem menyusun ulang kontainer dari bawah ke atas berdasarkan urutan pelabuhan tujuan:
  ```php
  // Get bay size for proper positioning
  $bayRows = $baySize['rows'] ?? 4;
  $rowCount = count($stackContainers);
  for ($i = 0; $i < $rowCount; $i++) {
      $rowPosition = $bayRows - 1 - $i;
      // ...
  ```
  Variabel `$baySize` tidak pernah didefinisikan di dalam method `swapBays`.
- **Dampak:** `$bayRows` akan selalu bernilai fallback `4` dan menghasilkan PHP Notice `Undefined variable: baySize`. Jika kapal simulasi yang digunakan memiliki tata letak 2, 3, 5, atau 6 tier/row, kontainer akan melayang di udara atau tersusun di luar batas grid kapal (*stacking collision / rendering glitch*).
- **Rekomendasi Perbaikan:**
  Ambil konfigurasi ukuran bay dari model ruangan di awal perulangan:
  ```php
  $baySizeConfig = is_string($room->bay_size) ? json_decode($room->bay_size, true) : $room->bay_size;
  $bayRows = $baySizeConfig['rows'] ?? 4;
  ```

---

### [BUG-BE-GAME-04] Ketiadaan Batasan `current_round <= total_rounds` Memicu Pergantian Ronde Tak Terbatas (Infinite Round Bug)
- **File:** `app/Http/Controllers/RoomController.php` (L920-1110)
- **Tingkat Urgensi:** HIGH
- **Penjelasan Masalah:**
  Pada method `swapBays`, sistem menjalankan update:
  ```php
  ShipBay::where('room_id', $room->id)->update([
      'processed_cards' => 0,
      'current_round' => DB::raw('current_round + 1'),
      'section' => 'section1'
  ]);
  ```
  Tidak ada pengecekan apakah `$shipBay->current_round` sudah mencapai `$room->total_rounds`.
- **Dampak:** Jika admin mengklik "Next Port / Swap Bays" pada ronde terakhir, sistem akan terus menambah ronde ke ronde 5, 6, dan seterusnya, mengakibatkan kebingungan data statistik, kartu unassigned null, dan status room tidak pernah berganti ke `'finished'`.
- **Rekomendasi Perbaikan:**
  Tambahkan validasi di awal `swapBays`:
  ```php
  $firstBay = ShipBay::where('room_id', $room->id)->first();
  if ($firstBay && $firstBay->current_round >= $room->total_rounds) {
      $room->status = 'finished';
      $room->save();
      return response()->json(['message' => 'Simulation completed. All rounds finished.'], 200);
  }
  ```

---

## 5. Perhitungan Finansial & Kinerja (Financial Summary & Penalties)

---

### [BUG-BE-FIN-01] Double Deduction (Pemotongan Ganda) Biaya Penalti pada Weekly Financial Performance
- **File:** `app/Http/Controllers/WeeklyPerformanceController.php` (L75-92) & `app/Http/Controllers/RoomController.php` (L906-912)
- **Tingkat Urgensi:** HIGH / CRITICAL
- **Penjelasan Masalah:**
  Pada saat evaluasi ronde di `RoomController::swapBays`:
  ```php
  $shipBay->penalty = $shipBay->penalty + ($shipBay->dock_warehouse_penalty ?? 0) + ($shipBay->restowage_penalty ?? 0) + ($shipBay->unrolled_penalty ?? 0);
  $shipBay->total_revenue = ($shipBay->revenue ?? 0) - ($shipBay->penalty ?? 0);
  ```
  Nilai `$shipBay->total_revenue` di database sudah merupakan laba bersih (*net revenue*) yang telah dikurangi seluruh penalti.
  Namun pada `WeeklyPerformanceController.php`:
  ```php
  $totalPenalty = $dockWarehousePenalty + $unrolledPenalty + $restowagePenalty;
  $revenue = $shipBay->total_revenue ?? 0; // Mengambil total_revenue yang SUDAH NET
  $finalRevenue = $revenue - $totalPenalty; // DIPOTONG PENALTI SEKALI LAGI!
  ```
- **Dampak:** Biaya penalti dipotong sebanyak dua kali pada laporan finansial mingguan. Pemain mengalami kerugian finansial yang salah hitung secara drastis, merusak akurasi penilaian performa dan ranking mahasiswa.
- **Rekomendasi Perbaikan:**
  Gunakan `$shipBay->revenue` (pendapatan kotor sebelum penalti) jika ingin menghitung `$finalRevenue = $revenue - $totalPenalty`:
  ```php
  $grossRevenue = $shipBay->revenue ?? 0;
  $finalRevenue = $grossRevenue - $totalPenalty;
  ```

---

## 6. Database, Eloquent Casting & Serialisasi (Double Encoding & Truncation)

---

### [BUG-BE-DB-01] Double JSON Encoding Akibat Konflik Antara Eloquent Attribute Casting (`'array'`) dan Manual `json_encode`
- **File:**
  - `app/Models/Room.php` (L40-47: `'bay_size' => 'array'`, `'users' => 'array'`, `'assigned_users' => 'array'`)
  - `app/Models/ShipBay.php` (L23: `'arena' => 'array'`)
  - `app/Models/ShipDock.php` (L15: `'arena' => 'array'`, `'dock_size' => 'array'`)
  - `app/Models/SimulationLog.php` (L26: `'arena_bay' => 'array'`, `'arena_dock' => 'array'`)
  - `app/Http/Controllers/ShipDockController.php` (L41-42)
  - `app/Http/Controllers/ShipBayController.php` (L763, L851)
  - `app/Http/Controllers/SimulationLogController.php` (L60-61)
- **Tingkat Urgensi:** HIGH
- **Penjelasan Masalah:**
  Model-model di atas mendefinisikan `$casts` dengan tipe `'array'`. Secara bawaan Laravel, Eloquent akan otomatis memanggil `json_encode()` saat atribut disimpan dan `json_decode()` saat atribut diakses.
  Namun di controller, pengembang secara manual memanggil:
  ```php
  $shipBay->arena = json_encode($arenaData);
  // atau
  $shipDock->arena = json_encode($arenaData);
  ```
  Akibatnya, Eloquent melakukan encoding kedua kalinya terhadap string JSON tersebut menjadi string ter-escape ganda di database MySQL (`"\"[{\\\"id\\\":1}]\""`). Saat dibaca kembali oleh kode lain yang memanggil `is_array($shipBay->arena)`, tipenya adalah `string`, bukan `array`.
- **Dampak:** Memicu error runtime PHP `Cannot use string offset as an array` atau `TypeError: Argument must be of type array, string given`.
- **Rekomendasi Perbaikan:**
  Hapus semua pemanggilan manual `json_encode()` pada atribut yang telah terdaftar di `$casts`. Cukup berikan array PHP asli:
  ```php
  $shipBay->arena = $arenaData;
  $shipDock->arena = $arenaData;
  ```

---

### [BUG-BE-DB-02] Potensi Data Truncation pada Kolom Konfigurasi JSON Kapal Besar
- **File:** `database/migrations/2024_09_14_084651_create_ship_bays_table.php` & `database/migrations/2024_09_14_084656_create_ship_docks_table.php`
- **Tingkat Urgensi:** MEDIUM / HIGH
- **Penjelasan Masalah:**
  Kolom `arena` dan riwayat log simulasi menyimpan seluruh objek kontainer lengkap dengan posisi x, y, z, koordinat cell, warna, dan status. Jika konfigurasi kapal berukuran besar (misal 5-6 bay, 6-8 row, 4-6 col) dengan puluhan kontainer, panjang string JSON dapat melampaui kapasitas kolom `TEXT` (maks 64 KB).
- **Dampak:** MySQL melempar error `SQLSTATE[22001]: String data, right truncated`, menyebabkan kegagalan penyimpanan state simulasi secara mendadak di tengah permainan.
- **Rekomendasi Perbaikan:**
  Ubah definisi kolom di migration menjadi `$table->json('arena')` atau `$table->longText('arena')`.

---

## 7. Reliabilitas, Exception Handling & Rate Limiting

---

### [BUG-BE-REL-01] Ketiadaan Rate Limiting / Throttle pada Operasi Pergerakan Simulasi
- **File:** `routes/api.php` (L138-142)
- **Tingkat Urgensi:** MEDIUM
- **Penjelasan Masalah:**
  Endpoint kritis seperti perpindahan kontainer `/ship-bays/{user}/moves` dan penerimaan kartu tidak dipasangi middleware `throttle`.
- **Dampak:** Jika peserta melakukan double-click cepat atau menggunakan script otomatis untuk memindahkan kontainer, database akan menerima request paralel yang memicu race condition pada pembaruan array kontainer dan pengurangan moves.
- **Rekomendasi Perbaikan:**
  Terapkan middleware `throttle:60,1` pada rute mutasi gameplay untuk membatasi maksimal 60 request per menit per user.

---

## RINGKASAN PRIORITAS PERBAIKAN BACKEND

| No | ID Bug | Modul / File | Tingkat Urgensi | Prioritas Tindakan |
|---|---|---|---|---|
| 1 | BUG-BE-SEC-01 | `UserController.php` / `routes/api.php` | CRITICAL | **SEGERA**: Lindungi `/users` dengan middleware admin & hapus `password_plain` dari response |
| 2 | BUG-BE-SEC-02 | `routes/api.php` / `UserOwnershipMiddleware.php` | CRITICAL | **SEGERA**: Perbaiki sintaks middleware string ke array dan sesuaikan parameter `{user}` |
| 3 | BUG-BE-GAME-01 | `CardTemporaryController.php` / `ShipBayController.php` | CRITICAL | **SEGERA**: Tambahkan filter `user_id` pada `acceptCardTemporary` & `rejectCardTemporary` |
| 4 | BUG-BE-CARD-02 | `CardController.php` (Generate & Import) | HIGH | Pindahkan validasi ke baris pertama dan gunakan `DB::transaction()` untuk cegah data loss |
| 5 | BUG-BE-FIN-01 | `WeeklyPerformanceController.php` | HIGH | Perbaiki rumus pendapatan kotor agar penalti tidak dipotong dua kali |
| 6 | BUG-BE-ROUTE-01 | `routes/api.php` (`/users/all-users`) | HIGH | Hapus `room.access` dari endpoint non-room agar tidak selalu 404 |
| 7 | BUG-BE-CARD-01 | `CardController.php` (`numericId % 5`) | HIGH | Hormati tipe kontainer pilihan user, hilangkan penimpaan paksa modulo |
| 8 | BUG-BE-GAME-03 | `RoomController.php` (`swapBays`) | HIGH | Deklarasikan konfigurasi `$baySize` agar stacking layout kapal non-4 tier tidak rusak |
| 9 | BUG-BE-GAME-04 | `RoomController.php` (`swapBays`) | HIGH | Tambahkan pengecekan `$currentRound >= $totalRounds` agar ronde tidak bertambah tanpa henti |
| 10 | BUG-BE-DB-01 | Eloquent Models & Controllers | HIGH | Hapus manual `json_encode()` pada atribut yang telah terdaftar di `$casts = ['array']` |
| 11 | BUG-BE-CARD-03 | `CardController.php` (`marketIntelligence()`) | MEDIUM | Ganti pemanggilan method relasi ke dynamic property `$deck->marketIntelligence` |
| 12 | BUG-BE-GAME-02 | `ShipBayController.php` (`incrementMoves`) | MEDIUM | Inisialisasi `$previousArena` sebelum evaluasi kontainer |
| 13 | BUG-BE-SEC-03 | `routes/api.php` (`/clear-cache`) | MEDIUM | Pasang middleware auth admin pada route maintenance artisan |
| 14 | BUG-BE-REL-01 | `routes/api.php` (Moves & Actions) | MEDIUM | Terapkan rate limiter / throttle pada endpoint simulasi real-time |

---

## REKOMENDASI ROADMAP TINDAKAN PERBAIKAN FULL-STACK

Untuk mengembalikan kestabilan sistem secara menyeluruh, disarankan mengikuti urutan langkah perbaikan berikut:

1. **Fase 1: Keamanan & Integritas Data (Day 1 - Urgent)**
   - Perbaiki kebocoran `password_plain` di `UserController.php` dan batasi `/users` ke admin saja.
   - Perbaiki sintaks middleware `user.ownership` dan route param `{user}` di backend.
   - Perbaiki `CardTemporaryController` agar selalu menyertakan `user_id` dalam pencarian kartu.
2. **Fase 2: Perbaikan Core Simulation & Gameplay (Day 1-2)**
   - Perbaiki tombol "Discharge All" di frontend (`Simulation.jsx`) yang selama ini terhenti di Section 1.
   - Perbaiki sinkronisasi WebSocket event `start_simulation` di `Room.jsx`.
   - Perbaiki penimpaan tipe kontainer modulo 5 dan pemanggilan Market Intelligence di `CardController.php`.
   - Perbaiki double deduction penalti di `WeeklyPerformanceController.php`.
3. **Fase 3: Stabilisasi Admin & API (Day 2-3)**
   - Perbaiki missing auth token di seluruh panel admin frontend (`ManualGeneratePanel`, `EditCardModal`, dll).
   - Migrasikan TanStack Query ke format v5 (`invalidateQueries({ queryKey: [...] })`).
   - Hapus pemanggilan manual `json_encode()` pada model backend yang memiliki `$casts = ['array']`.
4. **Fase 4: Optimasi Performa & Pembersihan (Day 3)**
   - Hapus delay tiruan `setTimeout(..., 2000)` di form frontend.
   - Hapus listener `mousemove` global pada `ShipBay.jsx` dan `ShipDock.jsx`.
   - Hapus file duplikat seperti `FinancialSummaryModal copy.jsx`.

---

# BAGIAN 3: HASIL VERIFIKASI INTEGRASI END-TO-END (FRONTEND + BACKEND)

Bagian ini menyajikan hasil evaluasi langsung saat kode **Frontend (`blc-shipping-frontend`)** dan **Backend (`blc-shipping-backend`)** diuji bekerja bersama secara terintegrasi (menghubungkan interaksi API, state data, siklus autentikasi, serta alur WebSocket).

---

## 1. Status Validitas Seluruh Bug (Verifikasi False Positive)

Setelah menganalisis integrasi kedua codebase secara menyeluruh:
- **Tingkat Validitas Bug:** **100% VALID (TIDAK ADA FALSE POSITIVE)**
- **Hasil Verifikasi:** Seluruh **18 temuan bug di Frontend** dan **14 temuan bug di Backend** tetap berstatus **BUG NYATA**.
- **Alasan Teknis:** Tidak ada satupun bug di satu sisi yang "secara kebetulan termitigasi atau diselesaikan" oleh kode di sisi lain. Sebaliknya, ketika Frontend dan Backend saling bertukar data, bug-bug ini **saling mengunci dan memperparah kegagalan sistem (*cascading failure*)**.

---

## 2. Matriks Dampak Gabungan & Efek Domino (Cascading Failure Analysis)

Berikut adalah analisis skenario nyata ketika bug di Frontend bertemu dengan bug di Backend:

### Skenario 1: Keruntuhan Total Sistem Keamanan & Pembajakan Akun Admin
- **Interaksi Kode:**
  - Frontend: `BUG-AUTH-02` (Rute admin seperti `/admin-home`, `/rooms/:roomId/detail` tidak memvalidasi `user.is_admin`).
  - Backend: `BUG-BE-SEC-01` (Endpoint publik `GET /api/users` tidak diproteksi auth dan membocorkan `'password_plain'`).
- **Dampak Nyata End-to-End:**
  Seorang peserta simulasi (mahasiswa) dapat membuka Postman/browser ke URL `http://backend/api/users`, mengunduh seluruh password plaintext milik administrator/dosen, login ke sistem, lalu membuka URL `/admin-home` di browser. Frontend membiarkan navigasi lolos, dan backend membiarkan pembacaan password lolos. Sistem simulasi dapat dibajak sepenuhnya dari luar.

### Skenario 2: Kelumpuhan Total Operasi Manajemen Kartu Admin
- **Interaksi Kode:**
  - Frontend: `BUG-CARD-01`, `BUG-CARD-02`, `BUG-CARD-03` (Form manual create, modal edit, dan delete card memanggil axios instance tanpa header `Authorization: Bearer <token>`).
  - Backend: Route `/cards` diproteksi ketat dengan middleware `['auth:sanctum', 'admin']`.
- **Dampak Nyata End-to-End:**
  Setiap kali admin menekan tombol "Create Card", "Save Changes" di modal edit, atau tombol "Delete Card", browser mengirim request tanpa token. Backend Sanctum langsung menolak dengan **HTTP 401 Unauthorized**. Admin mengira sistem rusak atau server down, padahal form frontend lupa melampirkan Bearer token.

### Skenario 3: Kuncian Permanen Alur Permainan di Section 1 (Discharge All)
- **Interaksi Kode:**
  - Frontend: `BUG-SIM-01` (Filter `targetContainers` tidak mengecek posisi `bay-`, sehingga kontainer di dock tetap dihitung sebagai target discharge).
  - Backend: Method `incrementMoves` mengecek restowage. Saat berhasil memindahkan kontainer ke dock, data dock dikembalikan ke frontend.
- **Dampak Nyata End-to-End:**
  Setelah pemain mengklik "Discharge All", frontend memanggil `fetchArenaData()` dan memuat ulang kontainer dock ke dalam `droppedItems`. Karena kontainer di dock tujuannya adalah pelabuhan saat ini, fungsi `canProceedToSectionTwo()` menganggap masih ada kontainer sasaran (`targetContainers.length > 0`). Tombol "Next Section" terus menampilkan pesan: *"Please discharge all containers destined for your port first!"*. Pemain terkunci di Section 1 tanpa bisa menerima kartu penjualan (Sales Call Cards) di Section 2.

### Skenario 4: Kerusakan Integritas Multiplayer (Kartu Tertukar Antar Pemain)
- **Interaksi Kode:**
  - Frontend: `Simulation.jsx` memanggil endpoint accept/reject kartu saat kartu penjualan direspon.
  - Backend: `BUG-BE-GAME-01` (`CardTemporaryController::acceptCardTemporary` & `rejectCardTemporary` mencari baris di database tanpa filter `user_id`).
- **Dampak Nyata End-to-End:**
  Di dalam satu ruangan dengan beberapa pemain yang menerima kartu dari deck yang sama, ketika Pemain A mengklik "Accept", query database mengambil baris pertama milik Pemain B. Kartu Pemain B berubah menjadi `accepted` secara tiba-tiba di layarnya, sementara kartu Pemain A tetap menggantung di status unfulfilled. Skor dan status permainan mahasiswa menjadi kacau.

### Skenario 5: Distorsi Penilaian Laba Mahasiswa (Pemotongan Penalti Ganda)
- **Interaksi Kode:**
  - Backend: `BUG-BE-FIN-01` (Pada `swapBays`, `$shipBay->total_revenue` sudah dipotong penalti. Lalu di `WeeklyPerformanceController`, penalti dipotong sekali lagi: `$finalRevenue = $revenue - $totalPenalty`).
  - Frontend: `FinancialSummaryModal.jsx` mengambil nilai `final_revenue` ini dan menampilkannya sebagai *Estimated Net Result*.
- **Dampak Nyata End-to-End:**
  Mahasiswa melihat nilai performa mingguan mereka anjlok secara drastis karena penalti dipotong dua kali lipat dari semestinya. Laporan laba/rugi simulasi yang menjadi bahan penilaian mata kuliah menjadi keliru secara matematis.

### Skenario 6: Broadcast Real-Time Bentrok Antar Ruangan Simulasi
- **Interaksi Kode:**
  - WebSocket Server: `blc-shipping-websocket/index.js` menggunakan `io.emit()` broadcast ke seluruh client tanpa pembagian room socket (`socket.join(roomId)`).
  - Frontend: `BUG-WS-02` (`Room.jsx` memiliki type-mismatch strict check `user.is_admin === false`).
- **Dampak Nyata End-to-End:**
  Jika dosen menjalankan simulasi di Kelas A (Room 1) dan Kelas B (Room 2) secara bersamaan, event WebSocket `start_simulation` atau `swap_bays` terpancar ke seluruh pengguna yang sedang online di server. Mahasiswa yang sedang menunggu di Room 2 dapat terganggu atau mengalami redirect tidak terduga ke ruang lain.

---

## 3. Catatan Ralat & Penegasan Teknis Interaksi Sistem

Berdasarkan hasil pengujian terintegrasi ini, berikut beberapa ralat dan penegasan arsitektural yang perlu diperhatikan oleh tim pengembang:

1. **Penegasan Solusi Sentral Token Frontend (`src/axios/axios.js`):**
   - **Analisis:** Awalnya bug `BUG-CARD-01`, `BUG-CARD-02`, dan `BUG-CARD-03` tampak seperti kelalaian di masing-masing komponen formulir.
   - **Ralat / Solusi Terbaik:** Masalah ini tidak perlu diperbaiki satu per satu di setiap komponen. Akar masalah sebenarnya adalah file konfigurasi `src/axios/axios.js` tidak memiliki Axios Request Interceptor. Cukup tambahkan interceptor global di `axios.js` untuk menyisipkan header `Authorization: Bearer ${sessionStorage.getItem("token")}`, maka seluruh panel admin dan fitur baru di masa depan otomatis terproteksi dan tidak akan pernah terkena 401 Unauthorized lagi.

2. **Keterkaitan Erat Antara Double JSON Encoding dan Truncation:**
   - **Analisis:** `BUG-BE-DB-01` (double JSON encoding) dan `BUG-BE-DB-02` (data truncation) saling memicu secara langsung.
   - **Penegasan:** Ketika string JSON di-encode dua kali oleh controller dan Eloquent, karakter tanda kutip di-escape menjadi `\"` berulang kali. Ini melipatgandakan ukuran payload hingga 200%-300%. Akibatnya, kolom MySQL bertipe `TEXT` menjadi penuh dan terpotong (*truncated*) jauh lebih cepat dari ukuran data aslinya.

3. **Perluasan Scope Realtime ke Microservice WebSocket:**
   - **Penegasan:** Di samping folder frontend dan backend, terdapat folder `blc-shipping-websocket` yang memegang peranan krusial dalam sinkronisasi. Untuk memastikan simulasi multi-room berjalan aman, file `index.js` di folder websocket harus menambahkan `socket.join(roomId)` dan mengganti `io.emit()` menjadi `io.to(roomId).emit()`.
