import "dotenv/config";
import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import { ExpressAuth } from "@auth/express";
import { authConfig } from "./lib/auth";
import { requireRole } from "./middleware/requireRole";
import { authRoutes } from "./routes/authRoutes";
import { bookingRoutes } from "./routes/bookingRoutes";
import { chatRoutes } from "./routes/chatRoutes";
import { paymentRoutes } from "./routes/paymentRoutes";
import { reviewRoutes } from "./routes/reviewRoutes";
import { userRoutes } from "./routes/userRoutes";
import { vehicleRoutes } from "./routes/vehicleRoutes";

const app = express();
const PORT = Number(process.env.PORT ?? 4000);
const CORS_ORIGIN = process.env.CORS_ORIGIN ?? "http://localhost:3000";

app.set("trust proxy", true);

app.use(
  cors({
    origin: CORS_ORIGIN.split(",").map((o) => o.trim()),
    credentials: true,
  })
);
app.use(express.json({ limit: "8mb" }));
app.use(express.urlencoded({ extended: true, limit: "8mb" }));
app.use(cookieParser());

app.get("/", (_req, res) => {
  res.json({
    success: true,
    message: "Rentify Backend API — modul Autentikasi & Armada Kendaraan.",
    endpoints: {
      validateRegister: "POST /api/auth/validate-register",
      verifyLivenessDummy: "POST /api/auth/verify-liveness-dummy",
      register: "POST /api/auth/register",
      me: "GET /api/auth/me",
      signIn: "GET /api/auth/signin",
      signInGoogle: "GET /api/auth/signin/google",
      credentialsCallback: "POST /api/auth/callback/credentials",
      session: "GET /api/auth/session",
      signOut: "POST /api/auth/signout",
      listVehicles: "GET /api/vehicles",
      myFleet: "GET /api/vehicles/my-fleet",
      uploadVehiclePhoto: "POST /api/vehicles/upload-photo",
      createVehicle: "POST /api/vehicles",
      vehicleDetail: "GET /api/vehicles/:id",
      updateVehicle: "PATCH /api/vehicles/:id",
      deleteVehicle: "DELETE /api/vehicles/:id",
      createBooking: "POST /api/bookings",
      listBookings: "GET /api/bookings",
      bookingDetail: "GET /api/bookings/:id",
      updateBookingStatus: "PATCH /api/bookings/:id/status",
      simulatePayment: "POST /api/payments/simulate",
      myProfile: "GET /api/users/profile",
      updateProfile: "PATCH /api/users/profile",
      publicProfile: "GET /api/users/:id/public",
      createReview: "POST /api/reviews",
      listReviews: "GET /api/reviews",
      hostPing: "GET /api/host/ping",
      guestPing: "GET /api/guest/ping",
      chat: "POST /api/chat (SSE)",
      chatSession: "GET /api/chat/sessions/:id",
      chatFeedback: "POST /api/chat/feedback",
    },
  });
});

app.get("/health", (_req, res) => {
  res.json({ success: true, message: "Server sehat." });
});

app.use("/api/auth", authRoutes);
app.use("/api/auth/*", ExpressAuth(authConfig));
app.use("/api/vehicles", vehicleRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/users", userRoutes);
app.use("/api/reviews", reviewRoutes);

app.get("/api/host/ping", requireRole("HOST", "ADMIN"), (_req, res) => {
  const session = res.locals.session;
  res.json({
    success: true,
    message: "Halo Host! Anda berhasil mengakses endpoint khusus Host.",
    user: session.user,
  });
});

app.get("/api/guest/ping", requireRole("GUEST", "ADMIN"), (_req, res) => {
  const session = res.locals.session;
  res.json({
    success: true,
    message: "Halo Guest! Anda berhasil mengakses endpoint khusus Guest.",
    user: session.user,
  });
});

app.use((_req, res) => {
  res.status(404).json({ success: false, message: "Endpoint tidak ditemukan." });
});

app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    const httpErr = err as { type?: string; status?: number };
    if (httpErr?.type === "entity.too.large" || httpErr?.status === 413) {
      res.status(413).json({
        success: false,
        message: "Ukuran payload terlalu besar (maksimal 8 MB).",
      });
      return;
    }

    if (
      err instanceof SyntaxError &&
      (httpErr?.type === "entity.parse.failed" || httpErr?.status === 400)
    ) {
      res.status(400).json({
        success: false,
        message: "Format JSON pada body request tidak valid.",
      });
      return;
    }

    console.error("[Express Error]", err);
    res.status(500).json({
      success: false,
      message: "Terjadi kesalahan internal pada server.",
    });
  }
);

app.listen(PORT, () => {
  console.log(`Rentify backend berjalan di http://localhost:${PORT}`);
  console.log(`Auth.js terpasang di http://localhost:${PORT}/api/auth/*`);
});
