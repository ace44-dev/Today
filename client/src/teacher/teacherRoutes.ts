export function teacherRoute(path: string) {
  const isTeacherSubdomain = window.location.hostname.toLowerCase().startsWith('teacher.');
  return isTeacherSubdomain ? path.replace(/^\/teacher/, '') || '/' : path;
}
