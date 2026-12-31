import { useEffect } from 'react';
import { moduleUrl, type ModuleSubdomain } from '../services/subdomains';

/** Rolning o'z modul subdomeniga (masalan, nashriyot uchun `publisher.`) o'tkazadi. */
export default function ModuleRedirect({ module, role }: { module: ModuleSubdomain; role?: string | null }) {
  useEffect(() => {
    window.location.replace(moduleUrl(module, '/', role));
  }, [module, role]);
  return null;
}
