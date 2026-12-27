import './globals.css'
import './lab-nav.css'
export const metadata = {
 title:'MATRIX Φ · Interactive research lab',
 description:'Run paired simulations, benchmark AI forecasts and test quantitative hypotheses with your own measurements in the MATRIX Φ lab.',
 icons:{icon:'/favicon.svg'}
}
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
