import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { initUiTheme } from './lib/uiTheme'
import './index.css'
import './styles/settingOverview.css'
import './styles/deckEditScrollModal.css'
import './styles/deckEditPanel.css'
import './styles/hoverGate.css'
import './styles/sharedUi.css'
import './styles/mainPage.css'
import './styles/hubPage.css'
import './styles/myPage.css'
import './styles/bossStage.css'
import './styles/tierBoard.css'
import './styles/guildWarOrder.css'
import './styles/mobile.css'
import './styles/themeSolidDark.css'
import App from './App.jsx'

initUiTheme()
import AppErrorBoundary from './components/AppErrorBoundary.jsx'
import { SuperAdminProvider } from './context/SuperAdminContext.jsx'
import { LoungeProvider } from './context/LoungeContext.jsx'
import { UserProfileProvider } from './context/UserProfileContext.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AppErrorBoundary>
      <SuperAdminProvider>
        <UserProfileProvider>
          <LoungeProvider>
            <App />
          </LoungeProvider>
        </UserProfileProvider>
      </SuperAdminProvider>
    </AppErrorBoundary>
  </StrictMode>,
)
