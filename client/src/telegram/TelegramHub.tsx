import { ArrowUpRight, GraduationCap, Presentation } from 'lucide-react';
import '../student/student-app.css';

const options = [
  {
    href: '/telegram/student',
    icon: <GraduationCap size={22} />,
    tone: 'mint',
    title: "O'quvchi kabineti",
    text: "Baholar, uyga vazifalar, coinlar va yutuqlar.",
  },
  {
    href: '/telegram/teacher',
    icon: <Presentation size={22} />,
    tone: 'sky',
    title: "O'qituvchi kabineti",
    text: "Guruhlar, jurnal va davomat.",
  },
] as const;

export default function TelegramHub() {
  return (
    <main className="st-app st-hub">
      <section className="st-hub-card">
        <span className="st-hub-mark"><GraduationCap size={24} /></span>
        <p className="st-hub-kicker">Today Ta'lim</p>
        <h1 className="st-hub-title">Qaysi kabinetni ochamiz?</h1>
        <p className="st-hub-lead">Kabinetni tanlang — qolganini biz eslab qolamiz.</p>

        <div className="st-hub-list">
          {options.map((option) => (
            <a className="st-hub-option" href={option.href} key={option.href}>
              <span className={`st-hub-icon st-hub-icon--${option.tone}`}>{option.icon}</span>
              <span className="st-hub-copy">
                <b>{option.title}</b>
                <small>{option.text}</small>
              </span>
              <ArrowUpRight size={18} className="st-hub-arrow" />
            </a>
          ))}
        </div>

        <p className="st-hub-foot">Kirish uchun kod va parol kerak bo'ladi.</p>
      </section>
    </main>
  );
}
