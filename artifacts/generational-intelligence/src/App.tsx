import { type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import NotFound from '@/pages/not-found';
import Home from '@/pages/Home';
import LegalPage from '@/pages/LegalPage';
import { PageMetadata } from '@/components/page-metadata';
import { Route, Switch, useLocation, Router as WouterRouter } from 'wouter';
const queryClient=new QueryClient();
function Router(){return <RoutedErrorBoundary><Switch>
  <Route path="/" component={Home}/>
  <Route path="/company-information"><LegalPage kind="company"/></Route>
  <Route path="/privacy"><LegalPage kind="privacy"/></Route>
  <Route path="/terms"><LegalPage kind="terms"/></Route>
  <Route component={NotFound}/>
</Switch></RoutedErrorBoundary>}
function RoutedErrorBoundary({children}:{children:ReactNode}){const [location]=useLocation();return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>}
function App({ssrPath}:{ssrPath?:string}={}){
 if(typeof window!=='undefined'&&import.meta.env.PROD&&window.location.hostname.toLowerCase()==='generational-intelligence.com'){
 window.location.replace('https://www.generational-intelligence.com'+window.location.pathname+window.location.search+window.location.hash);return null;}
 return <QueryClientProvider client={queryClient}><WouterRouter ssrPath={ssrPath} base={import.meta.env.BASE_URL.replace(/\/$/,'')}><PageMetadata/><Router/></WouterRouter></QueryClientProvider>
}
export default App;
