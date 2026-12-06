import { useEffect } from 'react';
import { moduleUrl, type ModuleSubdomain } from '../services/subdomains';

/** Rolning o'z modul subdomeniga (masalan, nashriyot uchun `publisher.`) o'tkazadi. */
export default function ModuleRedirect({ module }: { module: ModuleSubdomain }) {
  useEffect(() => {
    window.location.replace(moduleUrl(module, '/'));
  }, [module]);
  return null;
}
