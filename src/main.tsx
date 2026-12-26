import { createRoot } from 'react-dom/client'
import App from './App'
import { restoreDraft } from './draft'
import './style.css'

const start = () => createRoot(document.getElementById('root')!).render(<App />)
const hot = window.claude?.hot
if (hot?.ready) hot.ready(d => { restoreDraft(d); start() })
else { restoreDraft(hot?.data); start() }
