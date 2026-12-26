import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { authApi } from '@/lib/authApi'
import type { User } from '@/types/auth'

interface AuthContextValue {
  user: User | null
  accessToken: string | null
  isLoading: boolean
  login: (email: string, password: string) => Promise<User>
  loginWithEmailOtp: (email: string, code: string) => Promise<User>
  register: (payload: {
    full_name: string
    email: string
    password: string
    account_role: 'candidate' | 'recruiter'
    otp_code: string
  }) => Promise<User>
  requestRegistrationOtp: (email: string) => Promise<{
    message: string
    expires_in_seconds: number
    resend_cooldown_seconds: number
  }>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  // Access token is kept strictly in memory (never localStorage) to mitigate XSS.
  const [user, setUser] = useState<User | null>(null)
  const [accessToken, setAccessToken] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let active = true
    authApi
      .refresh()
      .then((res) => {
        if (!active) return
        setUser(res.user)
        setAccessToken(res.access_token)
      })
      .catch(() => {
        if (!active) return
        setUser(null)
        setAccessToken(null)
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const login = useCallback(async (email: string, password: string): Promise<User> => {
    const res = await authApi.login({ email, password })
    setUser(res.user)
    setAccessToken(res.access_token)
    return res.user
  }, [])

  const loginWithEmailOtp = useCallback(async (email: string, code: string): Promise<User> => {
    const response = await fetch('/api/v1/notify/auth/email-otp/verify', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, code }),
    })
    const payload = await response.json()
    if (!response.ok) {
      throw new Error(payload?.error?.message || 'OTP verification failed.')
    }
    setUser(payload.user as User)
    setAccessToken(String(payload.access_token))
    return payload.user as User
  }, [])

  const requestRegistrationOtp = useCallback(async (email: string) => {
    return await authApi.requestRegistrationOtp(email)
  }, [])

  const register = useCallback(
    async (payload: {
      full_name: string
      email: string
      password: string
      account_role: 'candidate' | 'recruiter'
      otp_code: string
    }): Promise<User> => {
      const res = await authApi.verifyRegistrationOtp(payload)
      setUser(res.user)
      setAccessToken(res.access_token)
      return res.user
    },
    [],
  )

  const logout = useCallback(async () => {
    try {
      await authApi.logout()
    } finally {
      setUser(null)
      setAccessToken(null)
    }
  }, [])

  return (
    <AuthContext.Provider
      value={{
        user,
        accessToken,
        isLoading,
        login,
        loginWithEmailOtp,
        requestRegistrationOtp,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
