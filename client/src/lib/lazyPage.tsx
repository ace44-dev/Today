import { lazy, Suspense, type ComponentType } from 'react';

const RELOAD_FLAG = 'today:chunk-reload';

/**
 * Yangi versiya chiqqandan keyin eski sahifadagi chunk nomlari serverda bo'lmaydi va import
 * yiqiladi. Bunday holda sahifani bir marta yangilaymiz; ikkinchi marta ham yiqilsa, xatoni ko'rsatamiz.
 */
function withReload<T>(load: () => Promise<T>): () => Promise<T> {
  return () =>
    load().then(
      (module) => {
        sessionStorage.removeItem(RELOAD_FLAG);
        return module;
      },
      (error: unknown) => {
        if (!sessionStorage.getItem(RELOAD_FLAG)) {
          sessionStorage.setItem(RELOAD_FLAG, '1');
          window.location.reload();
          return new Promise<T>(() => {});
        }
        throw error;
      },
    );
}

const fallback = (
  <div className="grid min-h-[40vh] place-items-center text-sm text-[#66746a]" aria-live="polite">
    Yuklanmoqda…
  </div>
);

/** Sahifani alohida chunk qilib, faqat kerak bo'lganda yuklaydi. Har sahifaning o'z Suspense chegarasi bor, qobiq (menyu) joyida qoladi. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyPage<C extends ComponentType<any>>(load: () => Promise<{ default: C }>) {
  const Page = lazy(withReload(load));
  function LazyPage(props: React.ComponentProps<C>) {
    return (
      <Suspense fallback={fallback}>
        <Page {...props} />
      </Suspense>
    );
  }
  return LazyPage;
}
