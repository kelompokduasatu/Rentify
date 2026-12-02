import bcrypt from "bcrypt";
import {
  PrismaClient,
  TransmissionType,
  UserRole,
  VehicleCategory,
  VerificationStatus,
} from "@prisma/client";

const prisma = new PrismaClient();

const DUMMY = [
  { name: "Host Dummy", email: "host@rentify.test", role: UserRole.HOST, phone: "081200000001" },
  { name: "Guest Dummy", email: "guest@rentify.test", role: UserRole.GUEST, phone: "081200000002" },
  { name: "Admin Dummy", email: "admin@rentify.test", role: UserRole.ADMIN, phone: "081200000003" },
];

const SAMPLE_VEHICLES = [
  {
    merk_model: "Honda HR-V 2023",
    kategori: VehicleCategory.MOBIL,
    harga_per_hari: 450000,
    foto_url: "/hrv.webp",
    transmisi: TransmissionType.AUTOMATIC,
    kapasitas: 5,
    lokasi: "Sleman",
    deskripsi:
      "SUV kompak modern dengan kabin lega, AC dingin, kamera parkir mundur, dan Apple CarPlay/Android Auto. Cocok untuk perjalanan keluarga maupun bisnis di area DIY.",
    status_ketersediaan: "AVAILABLE",
  },
  {
    merk_model: "Toyota Yaris 2022",
    kategori: VehicleCategory.MOBIL,
    harga_per_hari: 350000,
    foto_url: "/yaris.webp",
    transmisi: TransmissionType.AUTOMATIC,
    kapasitas: 5,
    lokasi: "Yogyakarta",
    deskripsi:
      "Hatchback lincah dan irit BBM, sangat nyaman untuk mobilitas dalam kota Yogyakarta. Unit terawat rutin di bengkel resmi dan siap lepas kunci.",
    status_ketersediaan: "AVAILABLE",
  },
  // Kendaraan demo chatbot (docs/chatbot/design-chatbot.md#data-seed-dan-skenario-demo).
  // Foto belum ada di public/: halaman menampilkan "Foto belum tersedia" sampai
  // berkas dengan nama ini ditambahkan.
  {
    merk_model: "Toyota Avanza 2022",
    kategori: VehicleCategory.MOBIL,
    harga_per_hari: 350000,
    foto_url: "/avanza.webp",
    transmisi: TransmissionType.MANUAL,
    kapasitas: 7,
    lokasi: "Yogyakarta",
    deskripsi:
      "MPV 7 penumpang yang irit dan bandel, bagasi cukup untuk koper keluarga. Cocok untuk mudik, wisata keluarga ke Kaliurang atau pantai Gunungkidul.",
    status_ketersediaan: "AVAILABLE",
  },
  {
    merk_model: "Mitsubishi Xpander 2023",
    kategori: VehicleCategory.MOBIL,
    harga_per_hari: 450000,
    foto_url: "/xpander.webp",
    transmisi: TransmissionType.AUTOMATIC,
    kapasitas: 7,
    lokasi: "Sleman",
    deskripsi:
      "MPV matic 7 kursi dengan suspensi empuk dan ground clearance tinggi, nyaman untuk perjalanan keluarga jarak jauh maupun jalan menanjak.",
    status_ketersediaan: "AVAILABLE",
  },
  {
    merk_model: "Toyota Innova Reborn 2021",
    kategori: VehicleCategory.MOBIL,
    harga_per_hari: 600000,
    foto_url: "/innova.webp",
    transmisi: TransmissionType.MANUAL,
    kapasitas: 7,
    lokasi: "Yogyakarta",
    deskripsi:
      "MPV diesel kabin luas dan kursi captain seat, tenaga kuat untuk rombongan keluarga atau perjalanan ke Dieng dan dataran tinggi.",
    status_ketersediaan: "AVAILABLE",
  },
  {
    merk_model: "Toyota Hiace Commuter 2020",
    kategori: VehicleCategory.MOBIL,
    harga_per_hari: 1200000,
    foto_url: "/hiace.webp",
    transmisi: TransmissionType.MANUAL,
    kapasitas: 15,
    lokasi: "Sleman",
    deskripsi:
      "Minibus 15 penumpang untuk rombongan kantor, study tour, atau wisata bersama. AC dingin sampai baris belakang.",
    status_ketersediaan: "AVAILABLE",
  },
  {
    merk_model: "Honda Brio 2023",
    kategori: VehicleCategory.MOBIL,
    harga_per_hari: 300000,
    foto_url: "/brio.webp",
    transmisi: TransmissionType.AUTOMATIC,
    kapasitas: 5,
    lokasi: "Bantul",
    deskripsi:
      "City car matic yang lincah dan mudah diparkir, hemat BBM untuk keliling kota atau ke pantai selatan Bantul.",
    status_ketersediaan: "AVAILABLE",
  },
  {
    merk_model: "Toyota Agya 2022",
    kategori: VehicleCategory.MOBIL,
    harga_per_hari: 250000,
    foto_url: "/agya.webp",
    transmisi: TransmissionType.MANUAL,
    kapasitas: 5,
    lokasi: "Yogyakarta",
    deskripsi:
      "Mobil mungil paling hemat untuk mahasiswa atau pasangan, irit dan murah untuk mobilitas harian di kota Yogyakarta.",
    status_ketersediaan: "AVAILABLE",
  },
  {
    merk_model: "Yamaha NMAX 2023",
    kategori: VehicleCategory.MOTOR,
    harga_per_hari: 100000,
    foto_url: "/nmax.webp",
    transmisi: TransmissionType.AUTOMATIC,
    kapasitas: 2,
    lokasi: "Yogyakarta",
    deskripsi:
      "Skuter matic 155cc yang nyaman berboncengan, jok lebar dan bagasi muat helm. Pas untuk keliling kota dan wisata ke Kaliurang.",
    status_ketersediaan: "AVAILABLE",
  },
  {
    merk_model: "Honda Beat 2022",
    kategori: VehicleCategory.MOTOR,
    harga_per_hari: 70000,
    foto_url: "/beat.webp",
    transmisi: TransmissionType.AUTOMATIC,
    kapasitas: 2,
    lokasi: "Bantul",
    deskripsi:
      "Motor matic ringan dan sangat irit, mudah dikendarai pemula. Cocok untuk harian atau jalan-jalan ke pantai Parangtritis.",
    status_ketersediaan: "AVAILABLE",
  },
];

/**
 * Pemesanan demo oleh Guest Dummy supaya filter tanggal dan rating chatbot
 * terlihat bekerja. Xpander yang CONFIRMED 5–7 Desember 2026 membuatnya
 * hilang dari skenario demo 2.
 */
const SAMPLE_BOOKINGS = [
  {
    merk_model: "Mitsubishi Xpander 2023",
    tanggal_mulai: "2026-12-05",
    tanggal_selesai: "2026-12-07",
    status_booking: "CONFIRMED",
    payment: "PAID",
    review: null,
  },
  {
    merk_model: "Toyota Avanza 2022",
    tanggal_mulai: "2026-11-01",
    tanggal_selesai: "2026-11-03",
    status_booking: "COMPLETED",
    payment: "PAID",
    review: { rating: 5, testimoni: "Mobil bersih, irit, dan Host ramah. Pas untuk liburan keluarga." },
  },
  {
    merk_model: "Toyota Innova Reborn 2021",
    tanggal_mulai: "2026-11-10",
    tanggal_selesai: "2026-11-12",
    status_booking: "COMPLETED",
    payment: "PAID",
    review: { rating: 4, testimoni: "Kabin lega dan kuat di tanjakan, hanya serah terimanya agak telat." },
  },
];

function dateOnly(value: string) {
  return new Date(`${value}T00:00:00.000Z`);
}

const PASSWORD = "password123";

async function main() {
  const passwordHash = await bcrypt.hash(PASSWORD, 12);
  let hostUserId: string | null = null;
  let guestUserId: string | null = null;

  for (const u of DUMMY) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: {
        name: u.name,
        role: u.role,
        phone: u.phone,
        passwordHash,
        verificationStatus: VerificationStatus.VERIFIED,
      },
      create: {
        ...u,
        passwordHash,
        verificationStatus: VerificationStatus.VERIFIED,
      },
      select: { id: true, email: true, role: true, verificationStatus: true },
    });
    if (user.role === UserRole.HOST) {
      hostUserId = user.id;
    }
    if (user.role === UserRole.GUEST) {
      guestUserId = user.id;
    }
    console.log(
      `  seed: ${user.email} (${user.role}, ${user.verificationStatus})`
    );
  }

  // Akun tanpa password, meniru user yang mendaftar lewat Google.
  // Dipakai untuk menguji bahwa login credentials menolaknya.
  const google = await prisma.user.upsert({
    where: { email: "google-only@rentify.test" },
    update: { passwordHash: null },
    create: { name: "Google Only", email: "google-only@rentify.test", passwordHash: null },
    select: { email: true, role: true },
  });
  console.log(`  seed: ${google.email} (${google.role}, tanpa password)`);

  if (hostUserId) {
    for (const v of SAMPLE_VEHICLES) {
      const existing = await prisma.vehicle.findFirst({
        where: {
          host_id: hostUserId,
          merk_model: v.merk_model,
        },
      });

      if (existing) {
        await prisma.vehicle.update({
          where: { id: existing.id },
          data: v,
        });
        console.log(`  seed vehicle (updated): ${v.merk_model} — Rp ${v.harga_per_hari.toLocaleString("id-ID")}/hari`);
      } else {
        await prisma.vehicle.create({
          data: {
            ...v,
            host_id: hostUserId,
          },
        });
        console.log(`  seed vehicle (created): ${v.merk_model} — Rp ${v.harga_per_hari.toLocaleString("id-ID")}/hari`);
      }
    }
  }

  if (hostUserId && guestUserId) {
    for (const b of SAMPLE_BOOKINGS) {
      const vehicle = await prisma.vehicle.findFirst({
        where: { host_id: hostUserId, merk_model: b.merk_model },
        select: { id: true, harga_per_hari: true },
      });
      if (!vehicle) continue;

      const start = dateOnly(b.tanggal_mulai);
      const end = dateOnly(b.tanggal_selesai);
      const days = Math.round((end.getTime() - start.getTime()) / 86_400_000);

      let booking = await prisma.booking.findFirst({
        where: { vehicle_id: vehicle.id, guest_id: guestUserId, tanggal_mulai: start },
        select: { id: true },
      });
      if (booking) {
        await prisma.booking.update({
          where: { id: booking.id },
          data: { tanggal_selesai: end, status_booking: b.status_booking },
        });
      } else {
        booking = await prisma.booking.create({
          data: {
            guest_id: guestUserId,
            vehicle_id: vehicle.id,
            tanggal_mulai: start,
            tanggal_selesai: end,
            status_booking: b.status_booking,
          },
          select: { id: true },
        });
      }

      await prisma.payment.upsert({
        where: { booking_id: booking.id },
        update: { jumlah_bayar: vehicle.harga_per_hari * days, status_pembayaran: b.payment },
        create: {
          booking_id: booking.id,
          jumlah_bayar: vehicle.harga_per_hari * days,
          status_pembayaran: b.payment,
        },
      });

      if (b.review) {
        const existingReview = await prisma.review.findFirst({
          where: { booking_id: booking.id, reviewer_id: guestUserId },
          select: { id: true },
        });
        if (existingReview) {
          await prisma.review.update({ where: { id: existingReview.id }, data: b.review });
        } else {
          await prisma.review.create({
            data: { booking_id: booking.id, reviewer_id: guestUserId, ...b.review },
          });
        }
      }

      console.log(
        `  seed booking: ${b.merk_model} ${b.tanggal_mulai}–${b.tanggal_selesai} (${b.status_booking})` +
          (b.review ? `, ulasan ${b.review.rating} bintang` : "")
      );
    }
  }

  console.log(`\nSemua user dummy memakai password: ${PASSWORD}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
