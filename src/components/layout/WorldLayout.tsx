import { Outlet } from 'react-router-dom'
import Navbar from './Navbar'

/** Full-screen layout for the explorable world: the floating nav stays, the footer does not. */
export default function WorldLayout() {
  return (
    <>
      <Navbar />
      <main id="main-content" tabIndex={-1} className="relative outline-none">
        <Outlet />
      </main>
    </>
  )
}
