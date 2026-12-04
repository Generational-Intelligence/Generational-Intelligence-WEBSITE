import { renderToString } from 'react-dom/server';
import App from './App';
export { pageMetadata, metadataFor, socialImage } from './lib/site-meta';
export function renderPage(path: string) {
  return renderToString(<App ssrPath={path}/>);
}
