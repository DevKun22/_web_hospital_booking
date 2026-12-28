-- Mã đặt lại mật khẩu cho tài khoản nội bộ.
ALTER TYPE "OtpPurpose" ADD VALUE IF NOT EXISTS 'PASSWORD_RESET';
