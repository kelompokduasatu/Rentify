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
];

const PASSWORD = "password123";

async function main() {
  const passwordHash = await bcrypt.hash(PASSWORD, 12);
  let hostUserId: string | null = null;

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
