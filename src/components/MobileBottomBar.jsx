import React from 'react'
import { BookOpen, Settings } from 'lucide-react'

/**
 * Bottom navigation bar
 * Shows: Saved Words, Settings
 */
const MobileBottomBar = ({ currentView, onNavigate, isGuest = false }) => {
  const navItems = [
    {
      id: 'dictionary',
      label: 'Saved Words',
      icon: BookOpen,
      activeColor: 'text-orange-600',
      inactiveColor: 'text-gray-500'
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: Settings,
      activeColor: 'text-orange-600',
      inactiveColor: 'text-gray-500'
    }
  ]

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 z-50"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="flex items-center justify-around h-16 px-2">
        {navItems.map((item) => {
          const Icon = item.icon
          const isActive =
            currentView === item.id ||
            (item.id === 'dictionary' && currentView === 'flashcards') ||
            (item.id === 'feed' && currentView === 'profile')
          
          const isDisabled = isGuest && (item.id === 'dictionary' || item.id === 'savedposts');

          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={`flex flex-col items-center justify-center flex-1 h-full transition-all duration-300 ${
                isActive && !isDisabled ? 'scale-105' : 'scale-100'
              } ${isDisabled ? 'opacity-50 cursor-not-allowed' : ''}`}
              aria-label={item.label}
              aria-current={isActive ? 'page' : undefined}
              disabled={isDisabled}
              title={isDisabled ? "Sign up to use this feature" : item.label}
            >
              <Icon
                className={`w-6 h-6 mb-1 transition-all duration-300 ${
                  isActive && !isDisabled ? item.activeColor : item.inactiveColor
                }`}
                strokeWidth={isActive && !isDisabled ? 2.5 : 2}
              />
              <span
                className={`text-xs font-medium transition-all duration-300 ${
                  isActive && !isDisabled ? item.activeColor : item.inactiveColor
                }`}
              >
                {item.label}
              </span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}

export default MobileBottomBar
