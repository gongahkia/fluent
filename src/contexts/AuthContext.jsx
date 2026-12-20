import { createContext, useContext, useEffect, useState } from 'react'
import { getUserProfile, createUserProfile } from '@/services/localDatabaseService'

// single on-device user; no sign-in. Name kept so existing useAuth() callers work unchanged
const LOCAL_USER = { id: 'local', uid: 'local', name: 'You' }

const DEFAULT_PROFILE = {
  name: 'You',
  targetLanguage: 'Japanese',
  settings: { appearance: { theme: 'light' } },
}

const AuthContext = createContext({})

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within an AuthProvider')
  return context
}

export const AuthProvider = ({ children }) => {
  const [userProfile, setUserProfile] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    ;(async () => {
      const result = await getUserProfile(LOCAL_USER.id)
      if (result.success) {
        setUserProfile({ ...result.data, settings: { appearance: { theme: result.data.settings?.appearance?.theme || 'light' }, ...result.data.settings } })
      } else {
        const created = await createUserProfile(LOCAL_USER.id, DEFAULT_PROFILE)
        setUserProfile(created.success ? created.data : DEFAULT_PROFILE)
      }
      setLoading(false)
    })()
  }, [])

  const value = { currentUser: LOCAL_USER, userProfile, setUserProfile, loading, isGuest: false }

  return <AuthContext.Provider value={value}>{!loading && children}</AuthContext.Provider>
}
