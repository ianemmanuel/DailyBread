// lib/api.ts

export const API_ENDPOINTS = {
  AUTH: {
    LOGIN: `${process.env.NEXT_PUBLIC_SERVER_URI}/api/merchant/login`,
    REFRESH_TOKEN: `${process.env.NEXT_PUBLIC_SERVER_URI}/api/auth/refresh-token`,
    LOGOUT: `${process.env.NEXT_PUBLIC_SERVER_URI}/api/auth/logout`,
    VERIFY_TOKEN: `${process.env.NEXT_PUBLIC_SERVER_URI}/api/auth/verify-access-token`,
    FETCH_USER:`${process.env.NEXT_PUBLIC_SERVER_URI}/api/auth/fetch-user`,
  },
  PROFILE:{
    CREATE_PROFILE: `${process.env.NEXT_PUBLIC_SERVER_URI}/api/merchant/create-profile`
  },
  REGISTER:{
    MERCHANT_REGISTRATION:`${process.env.NEXT_PUBLIC_SERVER_URI}/api/merchant/registration`,
    SEND_OTP: `${process.env.NEXT_PUBLIC_SERVER_URI}/api/merchant/send-otp`,
    VERIFY_EMAIL: `${process.env.NEXT_PUBLIC_SERVER_URI}/api/merchant/verify-email`,
  },
  BANKS: {
    FLUTTERWAVE_BANKS: `https://api.flutterwave.com/v3/banks/KE`,
    LINK_BANK_ACCOUNT: `${process.env.NEXT_PUBLIC_SERVER_URI}/api/merchant/bank-account`,
    UPDATE_BANK_ACCOUNT: `${process.env.NEXT_PUBLIC_SERVER_URI}/api/merchant/bank-account`
    
  }
}