import type { NextConfig } from "next";

import { LEGACY_DOCTOR_SLUGS, legacyDoctorSlug } from "./lib/legacy-doctor-slug";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "res.cloudinary.com" },
    ],
  },
  // Header bảo mật cho toàn bộ trang. Content-Security-Policy chưa giới hạn script vì các trang dựng sẵn không mang nonce được;
  // các chỉ thị dưới đây chặn nhúng trang, đổi gốc liên kết, gửi biểu mẫu ra ngoài và plugin cũ.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "base-uri 'self'; form-action 'self'; frame-ancestors 'self'; object-src 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          {
            // Micro chỉ cho chính trang này: nói để nhập câu hỏi cho trợ lý Kun.
            key: "Permissions-Policy",
            value: "camera=(), microphone=(self), geolocation=(), payment=()",
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      ...LEGACY_DOCTOR_SLUGS.map((slug) => ({ source: `/bac-si/${slug}`, destination: `/bac-si/${legacyDoctorSlug(slug)}`, permanent: true })),
      {
        source: "/departments",
        destination: "/chuyen-khoa",
        permanent: true,
      },
      {
        source: "/departments/:slug",
        destination: "/chuyen-khoa/:slug",
        permanent: true,
      },
      {
        source: "/doctors",
        destination: "/bac-si",
        permanent: true,
      },
      {
        source: "/doctors/:slug",
        destination: "/bac-si/:slug",
        permanent: true,
      },
      {
        source: "/packages",
        destination: "/goi-kham",
        permanent: true,
      },
      {
        source: "/packages/:slug",
        destination: "/goi-kham/:slug",
        permanent: true,
      },
      {
        source: "/faqs",
        destination: "/hoi-dap",
        permanent: true,
      },
      {
        source: "/guide/booking",
        destination: "/huong-dan/dat-lich",
        permanent: true,
      },
      {
        source: "/appointments/lookup",
        destination: "/tai-khoan/dang-nhap?next=/tai-khoan/lich-hen",
        permanent: true,
      },
      {
        source: "/tra-cuu-lich-hen",
        destination: "/tai-khoan/dang-nhap?next=/tai-khoan/lich-hen",
        permanent: true,
      },
      {
        source: "/search",
        destination: "/tim-kiem",
        permanent: true,
      },
      {
        source: "/payment/return",
        destination: "/thanh-toan/ket-qua",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
