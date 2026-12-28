// @chth/ui source. Edit this file; it is the kit, not a generated snapshot.
// CHTH ID, the shared sign-in: every word and every piece of markup on id.chth.wtf, and the cards
// products embed (link accounts, notification opt-in, the account chip, the guest receipt).
// Like the rest of the kit each piece is *Model() for React and *Html() for server-rendered pages,
// with the same classes (.chth-auth*, in brand.css). Nothing here needs a script: the sign-in
// buttons are a form, the language menu is a <details>; AUTH_PAGE_JS only adds polling, the
// countdown and loading states, and sonar.js the dot field behind the card.
//
// Consent rule, in every string: signing in or linking Telegram never turns notifications on.
// The opt-in card is a separate screen a product shows after Telegram is linked, with every
// switch off.

import { translator } from './locales.js';
import { buttonHtml, copyButtonHtml, switchHtml } from './controls.js';
import { badgeHtml, avatarHtml } from './display.js';
import { dialogHtml, popoverHtml } from './overlays.js';
import { navbarHtml, cookieNoticeHtml, THEME_INIT_JS } from './shell.js';
import { footerHtml, TERMS_URL, PRIVACY_URL } from './footer.js';
import { SONAR_JS } from './sonar.js';
import { esc, attr } from './html.js';

/** The central bot. If @BotFather refuses the handle, this is the one place to change it. */
export const AUTH_BOT_USERNAME = 'chththcbot';
/** Legacy identity host. New pages use the mounted `/id` path on the app origin. */
export const AUTH_ID_ORIGIN = 'https://id.chth.wtf';

/** `https://t.me/chththcbot`, with `?start=<param>` when given (login_<id>, link_<id>, ord_<token>, optin_<id>). */
export const botLink = (start) => `https://t.me/${AUTH_BOT_USERNAME}${start ? `?start=${encodeURIComponent(start)}` : ''}`;

// ---------------------------------------------------------------- words

/** @typedef {'en'|'fa'|'ar'|'ru'|'es'} Locale */

export const AUTH_STRINGS = {
  back: { en: 'Back to {host}', fa: 'بازگشت به {host}', ar: 'العودة إلى {host}', ru: 'Назад на {host}', es: 'Volver a {host}' },
  signinTitle: { en: 'Sign in', fa: 'ورود', ar: 'تسجيل الدخول', ru: 'Вход', es: 'Iniciar sesión' },
  signinSub: { en: 'Continue with your preferred account', fa: 'با حساب دلخواه‌تان ادامه دهید', ar: 'تابع بحسابك المفضّل', ru: 'Продолжите с удобным аккаунтом', es: 'Continúa con tu cuenta preferida' },
  google: { en: 'Google', fa: 'گوگل', ar: 'جوجل', ru: 'Google', es: 'Google' },
  telegram: { en: 'Telegram', fa: 'تلگرام', ar: 'تيليجرام', ru: 'Telegram', es: 'Telegram' },
  botHint: {
    en: 'Telegram opens @{bot} for a one-tap approval.',
    fa: 'تلگرام ربات @{bot} را برای تأیید یک‌لمسی باز می‌کند.',
    ar: 'يفتح تيليجرام @{bot} لموافقة بلمسة واحدة.',
    ru: 'Telegram откроет @{bot} для подтверждения одним касанием.',
    es: 'Telegram abre @{bot} para aprobar con un toque.',
  },
  wvHint: {
    en: "Google can't sign in inside Telegram's browser. Open this page in Chrome or Safari to use it.",
    fa: 'گوگل داخل مرورگر تلگرام ورود را نمی‌پذیرد. این صفحه را در Chrome یا Safari باز کنید.',
    ar: 'لا تسمح جوجل بتسجيل الدخول داخل متصفح تيليجرام. افتح هذه الصفحة في Chrome أو Safari.',
    ru: 'Google не пускает во встроенном браузере Telegram. Откройте страницу в Chrome или Safari.',
    es: 'Google no permite iniciar sesión dentro del navegador de Telegram. Abre esta página en Chrome o Safari.',
  },
  copyLink: { en: 'Copy link', fa: 'کپی پیوند', ar: 'نسخ الرابط', ru: 'Скопировать ссылку', es: 'Copiar enlace' },
  guest: { en: 'Continue as guest', fa: 'ادامه به‌عنوان مهمان', ar: 'المتابعة كضيف', ru: 'Продолжить как гость', es: 'Continuar como invitado' },
  verified: { en: 'Verified café', fa: 'کافهٔ تأییدشده', ar: 'مقهى موثّق', ru: 'Проверенное кафе', es: 'Café verificado' },
  shareTitle: { en: '{org} receives', fa: '{org} دریافت می‌کند', ar: 'يستلم {org}', ru: '{org} получит', es: '{org} recibe' },
  share1: { en: 'Your name and CHTH ID', fa: 'نام و CHTH ID شما', ar: 'اسمك ومعرّف CHTH', ru: 'Ваше имя и CHTH ID', es: 'Tu nombre y tu CHTH ID' },
  share2: { en: 'Your email, if you sign in with Google', fa: 'ایمیل شما، اگر با گوگل وارد شوید', ar: 'بريدك الإلكتروني إن سجّلت عبر جوجل', ru: 'Ваша почта, если вы входите через Google', es: 'Tu correo, si entras con Google' },
  sharePhone: { en: 'Share my verified phone', fa: 'اشتراک شمارهٔ تأییدشده', ar: 'مشاركة رقم هاتفي الموثّق', ru: 'Поделиться подтверждённым номером', es: 'Compartir mi teléfono verificado' },
  sharePhoneHint: {
    en: 'For the stamp card. Turn it off to keep your number private.',
    fa: 'برای کارت تمبر. برای خصوصی ماندن شماره، خاموشش کنید.',
    ar: 'لبطاقة الأختام. أوقفه لإبقاء رقمك خاصًا.',
    ru: 'Для карты штампов. Выключите, чтобы номер остался приватным.',
    es: 'Para la tarjeta de sellos. Desactívalo para mantener tu número privado.',
  },
  legal: {
    en: 'By signing in, you agree to our {terms} and {privacy}.',
    fa: 'با ورود، {terms} و {privacy} را می‌پذیرید.',
    ar: 'بتسجيل الدخول فإنك توافق على {terms} و{privacy}.',
    ru: 'Входя, вы принимаете {terms} и {privacy}.',
    es: 'Al iniciar sesión aceptas los {terms} y la {privacy}.',
  },
  terms: { en: 'Terms', fa: 'شرایط استفاده', ar: 'الشروط', ru: 'Условия', es: 'Términos' },
  privacy: { en: 'Privacy Policy', fa: 'حریم خصوصی', ar: 'سياسة الخصوصية', ru: 'Политику конфиденциальности', es: 'Política de privacidad' },
  noNotify: { en: 'Signing in never turns on notifications.', fa: 'ورود هرگز اعلان‌ها را روشن نمی‌کند.', ar: 'تسجيل الدخول لا يشغّل الإشعارات أبدًا.', ru: 'Вход никогда не включает уведомления.', es: 'Iniciar sesión nunca activa las notificaciones.' },
  dismiss: { en: 'Dismiss', fa: 'بستن', ar: 'إغلاق', ru: 'Закрыть', es: 'Cerrar' },
  approveTitle: { en: 'Confirm in Telegram', fa: 'در تلگرام تأیید کنید', ar: 'أكّد في تيليجرام', ru: 'Подтвердите в Telegram', es: 'Confirma en Telegram' },
  approveSub: {
    en: 'Tap Approve in @{bot} and check the code matches.',
    fa: 'در @{bot} روی تأیید بزنید و مطابقت کد را بررسی کنید.',
    ar: 'اضغط موافقة في @{bot} وتأكد من تطابق الرمز.',
    ru: 'Нажмите «Подтвердить» в @{bot} и сверьте код.',
    es: 'Pulsa Aprobar en @{bot} y comprueba que el código coincide.',
  },
  waiting: { en: 'Waiting for approval', fa: 'در انتظار تأیید', ar: 'بانتظار الموافقة', ru: 'Ждём подтверждения', es: 'Esperando aprobación' },
  code: { en: 'Match code', fa: 'کد تطبیق', ar: 'رمز التطابق', ru: 'Код сверки', es: 'Código de coincidencia' },
  openBot: { en: 'Open @{bot}', fa: 'باز کردن @{bot}', ar: 'فتح @{bot}', ru: 'Открыть @{bot}', es: 'Abrir @{bot}' },
  qr: { en: 'On desktop? Scan with your phone.', fa: 'روی رایانه‌اید؟ با گوشی اسکن کنید.', ar: 'على الحاسوب؟ امسح بهاتفك.', ru: 'За компьютером? Отсканируйте телефоном.', es: '¿En el ordenador? Escanea con tu móvil.' },
  another: { en: 'Use another method', fa: 'روش دیگر', ar: 'استخدم طريقة أخرى', ru: 'Другой способ', es: 'Usar otro método' },
  retTitle: { en: 'Welcome back', fa: 'خوش آمدید', ar: 'أهلًا بعودتك', ru: 'С возвращением', es: 'Te damos la bienvenida' },
  retSub: { en: 'Continue as the account you used last time.', fa: 'با همان حسابی که دفعهٔ قبل استفاده کردید ادامه دهید.', ar: 'تابع بالحساب الذي استخدمته آخر مرة.', ru: 'Продолжите с аккаунтом, который использовали в прошлый раз.', es: 'Continúa con la cuenta que usaste la última vez.' },
  viaGoogle: { en: 'via Google', fa: 'با گوگل', ar: 'عبر جوجل', ru: 'через Google', es: 'con Google' },
  viaTelegram: { en: 'via Telegram', fa: 'با تلگرام', ar: 'عبر تيليجرام', ru: 'через Telegram', es: 'con Telegram' },
  retCta: { en: 'Continue as {name}', fa: 'ادامه به‌عنوان {name}', ar: 'المتابعة باسم {name}', ru: 'Продолжить как {name}', es: 'Continuar como {name}' },
  retOther: { en: 'Use a different account', fa: 'استفاده از حساب دیگر', ar: 'استخدام حساب آخر', ru: 'Другой аккаунт', es: 'Usar otra cuenta' },
  linkTitle: { en: 'Link your accounts', fa: 'اتصال حساب‌ها', ar: 'اربط حساباتك', ru: 'Свяжите аккаунты', es: 'Vincula tus cuentas' },
  linkSub: { en: 'Sign in either way and keep one CHTH ID.', fa: 'از هر راه وارد شوید و یک CHTH ID داشته باشید.', ar: 'سجّل الدخول بأي طريقة واحتفظ بمعرّف CHTH واحد.', ru: 'Входите любым способом, а CHTH ID остаётся один.', es: 'Entra de cualquier forma y conserva un solo CHTH ID.' },
  connected: { en: 'Connected', fa: 'متصل', ar: 'متصل', ru: 'Подключено', es: 'Conectado' },
  notLinked: { en: 'Not linked', fa: 'متصل نیست', ar: 'غير مربوط', ru: 'Не связано', es: 'Sin vincular' },
  linkCtaTelegram: { en: 'Continue with Telegram', fa: 'ادامه با تلگرام', ar: 'المتابعة عبر تيليجرام', ru: 'Продолжить через Telegram', es: 'Continuar con Telegram' },
  linkCtaGoogle: { en: 'Continue with Google', fa: 'ادامه با گوگل', ar: 'المتابعة عبر جوجل', ru: 'Продолжить через Google', es: 'Continuar con Google' },
  linkNote: { en: 'Telegram asks you to confirm in @{bot}.', fa: 'تلگرام از شما می‌خواهد در @{bot} تأیید کنید.', ar: 'سيطلب تيليجرام تأكيدك في @{bot}.', ru: 'Telegram попросит подтвердить в @{bot}.', es: 'Telegram te pedirá confirmar en @{bot}.' },
  cancel: { en: 'Cancel', fa: 'انصراف', ar: 'إلغاء', ru: 'Отмена', es: 'Cancelar' },
  mergeLink: { en: 'Already have a separate account on the other side?', fa: 'در سمت دیگر حساب جداگانه دارید؟', ar: 'لديك حساب منفصل في الطرف الآخر؟', ru: 'Уже есть отдельный аккаунт с другой стороны?', es: '¿Ya tienes otra cuenta por el otro lado?' },
  mergeTitle: { en: 'Combine your two CHTH accounts?', fa: 'دو حساب CHTH ترکیب شوند؟', ar: 'دمج حسابَي CHTH؟', ru: 'Объединить два аккаунта CHTH?', es: '¿Combinar tus dos cuentas CHTH?' },
  mergeDesc: {
    en: 'Nothing is deleted. Both sign-ins will open the same account.',
    fa: 'چیزی حذف نمی‌شود. هر دو روش ورود همان حساب را باز می‌کنند.',
    ar: 'لن يُحذف شيء. سيفتح كلا الدخولين الحساب نفسه.',
    ru: 'Ничего не удаляется. Оба способа входа откроют один аккаунт.',
    es: 'No se borra nada. Ambos accesos abrirán la misma cuenta.',
  },
  merge1: { en: 'Gym workouts', fa: 'تمرین‌های باشگاه', ar: 'تمارين النادي', ru: 'Тренировки в Gym', es: 'Entrenos de Gym' },
  merge2: { en: 'Shop orders', fa: 'سفارش‌های فروشگاه', ar: 'طلبات المتجر', ru: 'Заказы в Shop', es: 'Pedidos de Shop' },
  merge3: { en: 'Café stamp cards', fa: 'کارت‌های تمبر کافه', ar: 'بطاقات أختام المقاهي', ru: 'Карты штампов кафе', es: 'Tarjetas de sellos de cafés' },
  mergeCta: { en: 'Combine accounts', fa: 'ترکیب حساب‌ها', ar: 'دمج الحسابات', ru: 'Объединить', es: 'Combinar cuentas' },
  doneTitle: { en: "You're signed in", fa: 'وارد شدید', ar: 'تم تسجيل دخولك', ru: 'Вы вошли', es: 'Has iniciado sesión' },
  doneSub: { en: 'Taking you back to {host}…', fa: 'در حال بازگشت به {host}…', ar: 'نعيدك إلى {host}…', ru: 'Возвращаем вас на {host}…', es: 'Volviendo a {host}…' },
  doneCta: { en: 'Return to {host}', fa: 'بازگشت به {host}', ar: 'العودة إلى {host}', ru: 'Вернуться на {host}', es: 'Volver a {host}' },
  accountTitle: { en: 'Your CHTH ID', fa: 'CHTH ID شما', ar: 'معرّف CHTH الخاص بك', ru: 'Ваш CHTH ID', es: 'Tu CHTH ID' },
  accountSub: { en: 'Signed in as {name}.', fa: 'وارد شده‌اید به‌عنوان {name}.', ar: 'مسجَّل الدخول باسم {name}.', ru: 'Вы вошли как {name}.', es: 'Sesión iniciada como {name}.' },
  linkAccounts: { en: 'Link accounts', fa: 'اتصال حساب‌ها', ar: 'ربط الحسابات', ru: 'Связать аккаунты', es: 'Vincular cuentas' },
  signOut: { en: 'Sign out', fa: 'خروج', ar: 'تسجيل الخروج', ru: 'Выйти', es: 'Cerrar sesión' },
  signIn: { en: 'Sign in', fa: 'ورود', ar: 'تسجيل الدخول', ru: 'Войти', es: 'Iniciar sesión' },
  devices: { en: 'Devices and notifications', fa: 'دستگاه‌ها و اعلان‌ها', ar: 'الأجهزة والإشعارات', ru: 'Устройства и уведомления', es: 'Dispositivos y notificaciones' },
  pro: { en: 'PRO', fa: 'PRO', ar: 'PRO', ru: 'PRO', es: 'PRO' },
  notifyTitle: { en: 'Telegram updates', fa: 'اعلان‌های تلگرام', ar: 'تحديثات تيليجرام', ru: 'Обновления в Telegram', es: 'Avisos por Telegram' },
  notifySub: {
    en: 'Linked to {handle} in @{bot}. Everything below is off until you turn it on.',
    fa: 'متصل به {handle} در @{bot}. همهٔ موارد زیر تا روشن نکنید خاموش‌اند.',
    ar: 'مرتبط بـ {handle} في @{bot}. كل ما يلي متوقف حتى تشغّله.',
    ru: 'Привязано к {handle} в @{bot}. Всё ниже выключено, пока вы не включите.',
    es: 'Vinculado a {handle} en @{bot}. Todo lo siguiente está desactivado hasta que lo actives.',
  },
  notifyPreview: { en: 'How it looks in Telegram', fa: 'در تلگرام این‌طور دیده می‌شود', ar: 'كيف يظهر في تيليجرام', ru: 'Как это выглядит в Telegram', es: 'Así se ve en Telegram' },
  notifyDetail: { en: 'Mute any time in @{bot}.', fa: 'هر زمان در @{bot} بی‌صدا کنید.', ar: 'يمكنك الكتم في أي وقت من @{bot}.', ru: 'Отключить можно в любой момент в @{bot}.', es: 'Silénciala cuando quieras en @{bot}.' },
  toastOn: { en: '{label} is on', fa: '{label} روشن شد', ar: 'تم تشغيل {label}', ru: '{label}: включено', es: '{label} activado' },
  toastOff: { en: '{label} is off', fa: '{label} خاموش شد', ar: 'تم إيقاف {label}', ru: '{label}: выключено', es: '{label} desactivado' },
  viewOrder: { en: 'View order', fa: 'دیدن سفارش', ar: 'عرض الطلب', ru: 'Открыть заказ', es: 'Ver pedido' },
  mute: { en: 'Mute {org}', fa: 'بی‌صدا کردن {org}', ar: 'كتم {org}', ru: 'Отключить {org}', es: 'Silenciar {org}' },
  muted: { en: 'Muted. Undo', fa: 'بی‌صدا شد. بازگردانی', ar: 'تم الكتم. تراجع', ru: 'Отключено. Вернуть', es: 'Silenciado. Deshacer' },
  unlinkTitle: { en: 'Get updates in Telegram', fa: 'اعلان‌ها را در تلگرام بگیرید', ar: 'احصل على التحديثات في تيليجرام', ru: 'Получайте обновления в Telegram', es: 'Recibe avisos en Telegram' },
  unlinkSub: {
    en: 'Link Telegram first. Nothing is sent until you turn updates on.',
    fa: 'اول تلگرام را متصل کنید. تا اعلان‌ها را روشن نکنید چیزی ارسال نمی‌شود.',
    ar: 'اربط تيليجرام أولًا. لن يُرسل شيء حتى تشغّل التحديثات.',
    ru: 'Сначала привяжите Telegram. Пока вы не включите обновления, ничего не отправляется.',
    es: 'Vincula Telegram primero. No se envía nada hasta que actives los avisos.',
  },
  unlinkCta: { en: 'Link Telegram', fa: 'اتصال تلگرام', ar: 'ربط تيليجرام', ru: 'Привязать Telegram', es: 'Vincular Telegram' },
  save: { en: 'Save', fa: 'ذخیره', ar: 'حفظ', ru: 'Сохранить', es: 'Guardar' },
  receiptTitle: { en: 'Track this order in @{bot}', fa: 'این سفارش را در @{bot} پیگیری کنید', ar: 'تتبّع هذا الطلب في @{bot}', ru: 'Следите за заказом в @{bot}', es: 'Sigue este pedido en @{bot}' },
  receiptSub: {
    en: 'Get "Preparing" and "Ready for pickup" for this order only. No account needed.',
    fa: 'فقط برای همین سفارش «در حال آماده‌سازی» و «آمادهٔ تحویل» را بگیرید. بدون حساب.',
    ar: 'استلم «قيد التحضير» و«جاهز للاستلام» لهذا الطلب فقط. دون حساب.',
    ru: 'Получайте «Готовится» и «Готов к выдаче» только по этому заказу. Аккаунт не нужен.',
    es: 'Recibe «Preparando» y «Listo para recoger» solo de este pedido. Sin cuenta.',
  },
  receiptCta: { en: 'Track on Telegram', fa: 'پیگیری در تلگرام', ar: 'تتبّع في تيليجرام', ru: 'Следить в Telegram', es: 'Seguir en Telegram' },
  receiptSave: { en: 'Save stamps with CHTH', fa: 'ذخیرهٔ تمبرها با CHTH', ar: 'احفظ الأختام مع CHTH', ru: 'Сохранить штампы с CHTH', es: 'Guardar sellos con CHTH' },
};

/** What the navbar types on id.chth.wtf. */
export const AUTH_WORDS = {
  en: ['CHTH ID', 'One account', 'No passwords'],
  fa: ['CHTH ID', 'یک حساب', 'بدون رمز عبور'],
  ar: ['CHTH ID', 'حساب واحد', 'بلا كلمات مرور'],
  ru: ['CHTH ID', 'Один аккаунт', 'Без паролей'],
  es: ['CHTH ID', 'Una cuenta', 'Sin contraseñas'],
};

/**
 * Sign-in errors by code. A page maps `?error=<code>` to one of these, never to the raw query
 * text; an unknown code reads as `oauth_failed`.
 */
export const AUTH_ERRORS = {
  access_denied: { en: 'You declined the authorization request.', fa: 'درخواست دسترسی را رد کردید.', ar: 'رفضتَ طلب التفويض.', ru: 'Вы отклонили запрос на доступ.', es: 'Rechazaste la solicitud de autorización.' },
  bot_denied: {
    en: "You tapped Deny in @{bot}, so this browser wasn't signed in.",
    fa: 'در @{bot} روی رد زدید، پس این مرورگر وارد نشد.',
    ar: 'ضغطتَ رفض في @{bot}، لذا لم يُسجَّل دخول هذا المتصفح.',
    ru: 'Вы нажали «Отклонить» в @{bot}, поэтому этот браузер не вошёл.',
    es: 'Pulsaste Rechazar en @{bot}, así que este navegador no inició sesión.',
  },
  bot_expired: {
    en: 'That sign-in request expired. Start again from this page.',
    fa: 'این درخواست ورود منقضی شد. از همین صفحه دوباره شروع کنید.',
    ar: 'انتهت صلاحية طلب تسجيل الدخول. ابدأ من جديد من هذه الصفحة.',
    ru: 'Запрос на вход истёк. Начните заново с этой страницы.',
    es: 'Esa solicitud de acceso caducó. Empieza de nuevo desde esta página.',
  },
  rate_limited: {
    en: 'Too many attempts. Wait a minute and try again.',
    fa: 'تلاش‌های زیاد. یک دقیقه صبر کنید و دوباره تلاش کنید.',
    ar: 'محاولات كثيرة. انتظر دقيقة ثم حاول مجددًا.',
    ru: 'Слишком много попыток. Подождите минуту и повторите.',
    es: 'Demasiados intentos. Espera un minuto e inténtalo de nuevo.',
  },
  invalid_redirect: {
    en: "That site isn't registered with CHTH ID, so we can't send you back to it.",
    fa: 'این سایت در CHTH ID ثبت نشده است، پس نمی‌توانیم شما را به آن برگردانیم.',
    ar: 'هذا الموقع غير مسجَّل في CHTH ID، لذا لا يمكننا إعادتك إليه.',
    ru: 'Этот сайт не зарегистрирован в CHTH ID, поэтому вернуть вас на него нельзя.',
    es: 'Ese sitio no está registrado en CHTH ID, así que no podemos devolverte a él.',
  },
  oauth_failed: { en: 'Authentication failed. Please try again.', fa: 'احراز هویت ناموفق بود. لطفاً دوباره تلاش کنید.', ar: 'فشلت المصادقة. حاول مرة أخرى.', ru: 'Не удалось войти. Попробуйте ещё раз.', es: 'La autenticación falló. Inténtalo de nuevo.' },
};

export const AUTH_ERROR_CODES = Object.freeze(Object.keys(AUTH_ERRORS));

/** The message for an error code in the page's language (unknown codes: `oauth_failed`). */
export function describeAuthError(locale, code) {
  const entry = AUTH_ERRORS[Object.hasOwn(AUTH_ERRORS, code) ? code : 'oauth_failed'];
  return (entry[locale] ?? entry.en).replace('{bot}', AUTH_BOT_USERNAME);
}

// ---------------------------------------------------------------- icons

// Google's four-colour G and Telegram's plane, from chth.shop's sign-in page.
export const GOOGLE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>';
export const TELEGRAM_SVG = '<svg viewBox="0 0 448 512" aria-hidden="true" fill="var(--chth-telegram)"><path d="M446.7 98.6l-67.6 318.8c-5.1 22.5-18.4 28.1-37.3 17.5l-103-75.9-49.7 47.8c-5.5 5.5-10.1 10.1-20.7 10.1l7.4-104.9 190.9-172.5c8.3-7.4-1.8-11.5-12.9-4.1L117.8 284 16.2 252.2c-22.1-6.9-22.5-22.1 4.6-32.7L418.2 66.4c18.4-6.9 34.5 4.1 28.5 32.2z"/></svg>';
const svg = (d) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONS = {
  back: svg('<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>'),
  arrowEnd: svg('<path d="M7 17 17 7"/><path d="M7 7h10v10"/>'),
  arrowRight: svg('<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>'),
  alert: svg('<circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/>'),
  x: svg('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
  link: svg('<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>'),
  check: svg('<path d="M20 6 9 17l-5-5"/>'),
  login: svg('<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="m10 17 5-5-5-5"/><path d="M15 12H3"/>'),
  logout: svg('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>'),
  devices: svg('<rect width="14" height="8" x="5" y="2" rx="2"/><rect width="20" height="8" x="2" y="14" rx="2"/><path d="M6 18h2"/><path d="M12 18h6"/>'),
};
const CHECK_DRAW = '<svg class="chth-auth__done-check" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';

const fill = (s, vars) => String(s).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
const tr = (locale) => {
  const t = translator(AUTH_STRINGS, locale);
  return (key, vars) => t(key, { bot: AUTH_BOT_USERNAME, ...vars });
};

// ---------------------------------------------------------------- the sign-in card

/**
 * Who is asking for the sign-in. `kind`: 'direct' (a visit to id.chth.wtf itself), 'first-party'
 * (Gym, Shop) or 'cafe' (a café's own Worker: its host is shown so the customer sees which
 * domain receives their name; `verified` marks a café deployed by Café Cloud).
 * @typedef {{ host: string, name?: string, org?: string, product?: string, kind?: 'direct'|'first-party'|'cafe', verified?: boolean }} AuthCaller
 */

const callerOf = (c = {}) => ({
  host: c.host ?? 'id.chth.wtf', name: c.name ?? c.host ?? 'CHTH ID', org: c.org ?? c.name ?? c.host ?? 'CHTH',
  product: c.product ?? 'wtf', kind: c.kind ?? 'direct', verified: !!c.verified,
});

/**
 * Everything a sign-in card shows, translated. `state`: 'signin', 'approve', 'returning', 'link',
 * 'done' or 'account'. The page fills in the URLs; nothing here fetches anything.
 * @param {Locale} locale
 * @param {{
 *   state?: 'signin'|'approve'|'returning'|'link'|'done'|'account',
 *   caller?: AuthCaller, error?: string|null, webview?: boolean,
 *   scopes?: string[], sharePhone?: boolean,
 *   action?: string, fields?: Record<string,string>,
 *   hrefs?: { guest?: string, other?: string, back?: string, return?: string, google?: string, telegram?: string, link?: string, signOut?: string, merge?: string, cancel?: string },
 *   approve?: { code: string, deepLink: string, qrSvg?: string, expiresIn?: number, pollUrl?: string, expiredHref?: string },
 *   returning?: { name: string, handle?: string, via?: 'google'|'telegram', avatar?: string },
 *   link?: { google: boolean, telegram: boolean, mergeAvailable?: boolean },
 *   account?: { name: string, handle?: string, via?: 'google'|'telegram', avatar?: string },
 * }} [opts]
 */
export function loginCardModel(locale, opts = {}) {
  const t = tr(locale);
  const caller = callerOf(opts.caller);
  const state = opts.state ?? 'signin';
  const vars = { host: caller.host, org: caller.org, site: caller.name };
  const cafe = caller.kind === 'cafe';
  const scopes = opts.scopes ?? ['profile', 'phone'];
  const titles = {
    signin: [t('signinTitle'), t('signinSub')],
    approve: [t('approveTitle'), t('approveSub')],
    returning: [t('retTitle'), t('retSub')],
    link: [t('linkTitle'), t('linkSub')],
    done: [t('doneTitle'), t('doneSub', vars)],
    account: [t('accountTitle'), t('accountSub', { name: opts.account?.name ?? '' })],
  };
  const [title, sub] = titles[state] ?? titles.signin;
  return {
    state, locale, caller, title, sub, vars,
    error: opts.error ? { code: opts.error, message: describeAuthError(locale, opts.error), dismiss: t('dismiss') } : null,
    webview: !!opts.webview,
    action: opts.action ?? '/auth/start',
    fields: opts.fields ?? {},
    hrefs: opts.hrefs ?? {},
    cafe,
    verifiedLabel: cafe && caller.verified ? t('verified') : null,
    share: cafe && (state === 'signin' || state === 'returning')
      ? {
        title: t('shareTitle', vars),
        rows: [t('share1'), ...(scopes.includes('email') ? [t('share2')] : [])],
        phone: scopes.includes('phone') ? { name: 'share_phone', label: t('sharePhone'), hint: t('sharePhoneHint'), checked: opts.sharePhone !== false } : null,
      }
      : null,
    guestLabel: cafe ? t('guest') : null,
    providers: { google: t('google'), telegram: t('telegram') },
    hints: { bot: t('botHint'), webview: t('wvHint'), copyLink: t('copyLink') },
    legal: {
      // The translator fills every {word} it is given, and `tr` always passes {bot}, so {terms}
      // and {privacy} would be wiped before the links are written. Read the template raw.
      text: AUTH_STRINGS.legal[locale] ?? AUTH_STRINGS.legal.en,
      terms: t('terms'), privacy: t('privacy'), noNotify: t('noNotify'),
      // A missing href keeps the word in the sentence. An empty string is missing; omitting the option uses the CHTH pages.
      termsHref: opts.termsHref === undefined ? TERMS_URL : (opts.termsHref || null),
      privacyHref: opts.privacyHref === undefined ? PRIVACY_URL : (opts.privacyHref || null),
    },
    approve: opts.approve ? {
      ...opts.approve, waiting: t('waiting'), codeLabel: t('code'), openBot: t('openBot'), qrNote: t('qr'), another: t('another'),
    } : null,
    returning: opts.returning ? {
      ...opts.returning, via: opts.returning.via === 'telegram' ? t('viaTelegram') : t('viaGoogle'),
      viaProvider: opts.returning.via === 'telegram' ? 'telegram' : 'google',
      cta: t('retCta', { name: String(opts.returning.name).split(/\s+/)[0] }), other: t('retOther'),
    } : null,
    account: opts.account ? {
      ...opts.account, via: opts.account.via === 'telegram' ? t('viaTelegram') : t('viaGoogle'),
      linkLabel: t('linkAccounts'), signOutLabel: t('signOut'), devicesLabel: t('devices'),
    } : null,
    link: opts.link ? {
      ...opts.link, google: { connected: !!opts.link.google, name: t('google') }, telegram: { connected: !!opts.link.telegram, name: t('telegram') },
      connectedLabel: t('connected'), notLinkedLabel: t('notLinked'),
      cta: opts.link.telegram ? t('linkCtaGoogle') : t('linkCtaTelegram'), ctaProvider: opts.link.telegram ? 'google' : 'telegram',
      note: t('linkNote'), cancel: t('cancel'),
      merge: {
        link: t('mergeLink'), title: t('mergeTitle'), description: t('mergeDesc'), items: [t('merge1'), t('merge2'), t('merge3')], cta: t('mergeCta'),
      },
    } : null,
    doneCta: t('doneCta', vars),
    backLabel: t('back', vars),
  };
}

const hidden = (fields) => Object.entries(fields).map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`).join('');

function headHtml(m, { badges = true } = {}) {
  const c = m.caller;
  const caller = badges
    ? '<div class="chth-auth__caller">'
      + `<span class="chth-badge chth-badge--neutral"><span class="chth-badge__dot" aria-hidden="true"></span><span class="chth-auth__host" dir="ltr">${esc(c.host)}</span></span>`
      + (m.verifiedLabel ? badgeHtml({ label: m.verifiedLabel, tone: 'success' }) : '') + '</div>'
    : '';
  const lead = m.state === 'done' ? `<div class="chth-auth__done-ring">${CHECK_DRAW}</div>` : '';
  return `<div class="chth-auth__head">${caller}${lead}<h1 class="chth-auth__title">${esc(m.title)}</h1><p class="chth-auth__sub">${esc(m.sub)}</p></div>`;
}

const legalLink = (href, label) => (href ? `<a href="${esc(href)}">${esc(label)}</a>` : esc(label));

function legalHtml(m) {
  const l = m.legal;
  if (!l?.text) return '';
  const line = fill(esc(l.text), { terms: legalLink(l.termsHref, l.terms), privacy: legalLink(l.privacyHref, l.privacy) });
  return `<p class="chth-auth__legal">${line}<br><span>${esc(l.noNotify)}</span></p>`;
}

const alertHtml = (m) => (m.error
  ? `<div class="chth-auth__alert" role="alert" data-code="${esc(m.error.code)}">${ICONS.alert}<p>${esc(m.error.message)}</p>`
    + `<button type="button" data-auth-dismiss aria-label="${esc(m.error.dismiss)}">${ICONS.x}</button></div>`
  : '');

function providerButton(m, provider, { primary = false } = {}) {
  return buttonHtml({
    label: m.providers[provider], variant: primary ? 'primary' : 'secondary', size: 'md', block: true, type: 'submit',
    icon: provider === 'google' ? GOOGLE_SVG : TELEGRAM_SVG, name: 'provider', value: provider,
    className: `chth-auth__provider chth-auth__provider--${provider}`,
  });
}

function shareHtml(m) {
  if (!m.share) return '';
  const s = m.share;
  const phone = s.phone ? switchHtml({ label: s.phone.label, hint: s.phone.hint, name: s.phone.name, id: 'chth-share-phone', checked: s.phone.checked }) : '';
  return '<div class="chth-auth__share">'
    + `<p class="chth-auth__share-title">${esc(s.title)}</p>`
    + `<ul>${s.rows.map((r) => `<li>${ICONS.check}<span>${esc(r)}</span></li>`).join('')}</ul>`
    + phone + '</div>';
}

function signinBody(m) {
  const tgFirst = m.webview;
  const grid = tgFirst ? providerButton(m, 'telegram', { primary: true }) + providerButton(m, 'google') : providerButton(m, 'google') + providerButton(m, 'telegram');
  const hint = m.webview
    ? `<div class="chth-auth__wv"><p>${esc(m.hints.webview)}</p>${copyButtonHtml(m.locale, { text: m.hrefs.back ?? '', label: m.hints.copyLink, variant: 'ghost', size: 'sm' })}</div>`
    : `<p class="chth-auth__hint">${esc(m.hints.bot)}</p>`;
  const guest = m.guestLabel && m.hrefs.guest
    ? `<div class="chth-auth__guest">${buttonHtml({ label: m.guestLabel, variant: 'ghost', block: true, href: m.hrefs.guest })}</div>` : '';
  return `<form class="chth-auth__card" method="post" action="${esc(m.action)}" data-auth-form>${alertHtml(m)}${hidden(m.fields)}`
    + `<div class="chth-auth__grid">${grid}</div>${hint}${shareHtml(m)}</form>${guest}${legalHtml(m)}`;
}

function approveBody(m) {
  const a = m.approve;
  const qr = a.qrSvg ? `<div class="chth-auth__qr"><div class="chth-auth__qr-tile" aria-hidden="true">${a.qrSvg}</div><span>${esc(a.qrNote)}</span></div>` : '';
  const remaining = Math.max(0, Math.floor(a.expiresIn ?? 180));
  const clock = `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`;
  return `<div class="chth-auth__card"${attr('data-auth-poll', a.pollUrl)}${attr('data-auth-expired', a.expiredHref)}>${alertHtml(m)}`
    + `<div class="chth-auth__status">${badgeHtml({ label: a.waiting, tone: 'info', dot: true })}<span class="chth-auth__timer" data-countdown="${remaining}">${clock}</span></div>`
    + `<div class="chth-auth__codebox"><span>${esc(a.codeLabel)}</span><strong dir="ltr">${esc(a.code)}</strong></div>${qr}`
    + buttonHtml({ label: a.openBot, variant: 'primary', block: true, icon: ICONS.arrowEnd, iconEnd: true, href: a.deepLink, attrs: { target: '_blank', rel: 'noopener' } })
    + buttonHtml({ label: a.another, variant: 'ghost', block: true, href: m.hrefs.other ?? '#' })
    + `</div>${legalHtml(m)}`;
}

function returningBody(m) {
  const r = m.returning;
  const who = `<div class="chth-auth__who">${avatarHtml({ name: r.name, src: r.avatar, size: 'lg' })}<div><strong>${esc(r.name)}</strong>`
    + `<span>${r.handle ? `<bdi dir="ltr">${esc(r.handle)}</bdi> · ` : ''}${esc(r.via)}</span></div>`
    + `<span class="chth-auth__who-ico">${r.viaProvider === 'telegram' ? TELEGRAM_SVG : GOOGLE_SVG}</span></div>`;
  return `<form class="chth-auth__card" method="post" action="${esc(m.hrefs.continue ?? '/authorize/continue')}" data-auth-form>${alertHtml(m)}${hidden(m.fields)}${who}${shareHtml(m)}`
    + buttonHtml({ label: r.cta, variant: 'primary', block: true, type: 'submit', icon: ICONS.arrowRight, iconEnd: true, className: 'chth-auth__continue' })
    + buttonHtml({ label: r.other, variant: 'ghost', block: true, href: m.hrefs.other ?? '#' })
    + `</form>${legalHtml(m)}`;
}

function linkBody(m) {
  const l = m.link;
  const node = (p, svgIcon, badge) => `<div class="chth-auth__node"><span class="chth-auth__node-ico">${svgIcon}</span><strong>${esc(p.name)}</strong>${badge}</div>`;
  const conn = badgeHtml({ label: l.connectedLabel, tone: 'success', dot: true });
  const none = badgeHtml({ label: l.notLinkedLabel, tone: 'neutral' });
  const dialog = l.mergeAvailable || l.merge.link
    ? dialogHtml(m.locale, {
      id: 'chth-merge-dialog', title: l.merge.title, description: l.merge.description, sheet: true, size: 'sm',
      body: `<ul class="chth-auth__merge">${l.merge.items.map((i) => `<li>${ICONS.check}<span>${esc(i)}</span></li>`).join('')}</ul>`,
      actions: buttonHtml({ label: l.cancel, variant: 'ghost', type: 'submit', value: 'cancel' })
        + `<button type="submit" class="chth-btn chth-btn--primary chth-btn--md" form="chth-link-merge" value="merge"><span class="chth-btn__label">${esc(l.merge.cta)}</span></button>`,
    }) : '';
  const mergeForm = `<form id="chth-link-merge" method="post" action="${esc(m.hrefs.merge ?? '/link/merge')}">${hidden(m.fields)}</form>`;
  return `<div class="chth-auth__card">${alertHtml(m)}`
    + `<div class="chth-auth__pair">${node(l.google, GOOGLE_SVG, l.google.connected ? conn : none)}<span class="chth-auth__join">${ICONS.link}</span>${node(l.telegram, TELEGRAM_SVG, l.telegram.connected ? conn : none)}</div>`
    + `<form method="post" action="${esc(m.hrefs.link ?? '/link/start')}">${hidden(m.fields)}`
    + buttonHtml({
      label: l.cta, variant: 'primary', block: true, type: 'submit', name: 'provider', value: l.ctaProvider,
      icon: l.ctaProvider === 'google' ? GOOGLE_SVG : TELEGRAM_SVG, className: `chth-auth__provider chth-auth__provider--${l.ctaProvider}`,
    }) + '</form>'
    + (l.ctaProvider === 'telegram' ? `<p class="chth-auth__hint">${esc(l.note)}</p>` : '')
    + (dialog ? `<button type="button" class="chth-auth__textlink" data-chth-open="chth-merge-dialog" aria-haspopup="dialog">${esc(l.merge.link)}</button>` : '')
    + buttonHtml({ label: l.cancel, variant: 'ghost', block: true, href: m.hrefs.cancel ?? m.hrefs.back ?? '/' })
    + `</div>${dialog}${mergeForm}${legalHtml(m)}`;
}

function accountBody(m) {
  const a = m.account;
  const who = `<div class="chth-auth__who">${avatarHtml({ name: a.name, src: a.avatar, size: 'lg' })}<div><strong>${esc(a.name)}</strong>`
    + `<span>${a.handle ? `<bdi dir="ltr">${esc(a.handle)}</bdi> · ` : ''}${esc(a.via)}</span></div></div>`;
  return `<div class="chth-auth__card">${alertHtml(m)}${who}`
    + buttonHtml({ label: a.linkLabel, variant: 'secondary', block: true, href: m.hrefs.link ?? '/link', icon: ICONS.link })
    + `<form method="post" action="${esc(m.hrefs.signOut ?? '/auth/logout')}">${hidden(m.fields)}`
    + buttonHtml({ label: a.signOutLabel, variant: 'ghost', block: true, type: 'submit', icon: ICONS.logout }) + '</form></div>'
    + legalHtml(m);
}

function doneBody(m) {
  return `<div class="chth-auth__card">${alertHtml(m)}`
    + buttonHtml({ label: m.doneCta, variant: 'primary', block: true, href: m.hrefs.return ?? '/', icon: ICONS.arrowRight, iconEnd: true }) + '</div>';
}

/** The card column for one state: head, card and legal line (the body of loginPageHtml). */
export function loginCardHtml(locale, opts = {}) {
  const m = loginCardModel(locale, opts);
  const body = { signin: signinBody, approve: approveBody, returning: returningBody, link: linkBody, done: doneBody, account: accountBody }[m.state] ?? signinBody;
  return headHtml(m, { badges: m.state !== 'account' }) + body(m);
}

// ---------------------------------------------------------------- the page

/** Runs on the sign-in page: loading states, the approval poll, the countdown, closing alerts. */
export const AUTH_PAGE_JS = `(function(){
var d=document;
function busy(b){if(!b||b.classList.contains('is-loading'))return;b.classList.add('is-loading');b.setAttribute('aria-busy','true')}
d.addEventListener('submit',function(e){var f=e.target.closest&&e.target.closest('[data-auth-form]');if(!f)return;var s=e.submitter;
  setTimeout(function(){busy(s);var all=f.querySelectorAll('button[type=submit]');for(var i=0;i<all.length;i++)all[i].disabled=true;if(s&&s.name){var h=d.createElement('input');h.type='hidden';h.name=s.name;h.value=s.value;f.appendChild(h)}},0)});
d.addEventListener('click',function(e){var x=e.target.closest&&e.target.closest('[data-auth-dismiss]');if(!x)return;var a=x.closest('.chth-auth__alert');a.style.transition='opacity .2s, transform .2s';a.style.opacity=0;a.style.transform='translateY(-8px)';setTimeout(function(){a.remove()},200)});
var tg=!!window.TelegramWebviewProxy&&!/[?&]ctx=tg/.test(location.search);
if(tg){location.replace(location.pathname+(location.search?location.search+'&':'?')+'ctx=tg');return}
var card=d.querySelector('[data-auth-poll]');
if(card){
  var url=card.getAttribute('data-auth-poll'),expired=card.getAttribute('data-auth-expired'),clock=card.querySelector('[data-countdown]'),left=clock?+clock.getAttribute('data-countdown'):180,done=false;
  function go(href){if(done)return;done=true;location.assign(href)}
  var ticker=setInterval(function(){left=Math.max(0,left-1);if(clock)clock.textContent=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');if(!left){clearInterval(ticker);if(expired)go(expired)}},1000);
  (function poll(){if(done)return;fetch(url,{headers:{accept:'application/json'},credentials:'same-origin'}).then(function(r){return r.json()}).then(function(j){
    if(j.status==='approved'&&j.redirect)return go(j.redirect);if((j.status==='denied'||j.status==='expired')&&j.redirect)return go(j.redirect);setTimeout(poll,1500)}).catch(function(){setTimeout(poll,3000)})})();
}
var auto=d.querySelector('[data-auth-redirect]');if(auto)setTimeout(function(){location.replace(auto.getAttribute('data-auth-redirect'))},900);
})();`;

const FONT_URLS = [
  'https://fonts.googleapis.com/css2?family=Outfit:wght@400..800&family=Plus+Jakarta+Sans:wght@300..800&display=swap',
  'https://fonts.googleapis.com/css2?family=Vazirmatn:wght@300..900&display=swap',
  'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400..700&display=swap',
];

/**
 * The whole sign-in page for id.chth.wtf: the kit's navbar and footer around the card, the Sonar
 * field behind it, cookie notice, theme and language from the shell. `opts` is loginCardModel's,
 * plus `cssHref` (the page's brand.css), `flagBase` (where the language flags are served),
 * `shellJs` (SHELL_JS from shell-script.js, which the build generates), `scriptNonce` (CSP nonce for the inline scripts), `langHref` (language menu links),
 * `redirect` (the done state sends the browser there) and `title`.
 * @param {Locale} locale
 */
export function loginPageHtml(locale, opts = {}) {
  const t = tr(locale);
  const caller = callerOf(opts.caller);
  const dir = locale === 'fa' || locale === 'ar' ? 'rtl' : 'ltr';
  const nonce = opts.scriptNonce ? ` nonce="${esc(opts.scriptNonce)}"` : '';
  const back = caller.kind !== 'direct' && opts.hrefs?.back
    ? `<a class="chth-nav__icon chth-auth__back" href="${esc(opts.hrefs.back)}" aria-label="${esc(t('back', { host: caller.host }))}" title="${esc(t('back', { host: caller.host }))}">${ICONS.back}</a>` : '';
  const nav = navbarHtml(locale, 'wtf', {
    words: AUTH_WORDS[locale] ?? AUTH_WORDS.en, leadHref: opts.leadHref ?? opts.idOrigin ?? '/', home: 'https://chth.wtf', account: null,
    extra: back, flagBase: opts.flagBase, langHref: opts.langHref,
  });
  const footer = footerHtml(locale, 'wtf', { links: { source: 'https://github.com/chethober/chth.hub', docs: null } });
  const cardOpts = { ...opts, hrefs: { ...opts.hrefs } };
  return `<!doctype html><html lang="${esc(locale)}" dir="${dir}" data-chth-product="${esc(caller.product)}"${opts.webview ? ' data-chth-ctx="tg"' : ''}><head>`
    + '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><meta name="robots" content="noindex">'
    + `<title>${esc(opts.title ?? `${t('signinTitle')} | CHTH ID`)}</title>`
    + (opts.fonts === false ? '' : FONT_URLS.map((h) => `<link rel="stylesheet" href="${h}">`).join(''))
    + `<link rel="stylesheet" href="${esc(opts.cssHref ?? '/assets/brand.css')}">`
    + `<script${nonce}>${THEME_INIT_JS}</script></head>`
    + `<body class="chth-auth" data-caller="${esc(caller.kind)}">${nav}`
    + '<main class="chth-auth__stage" data-sonar><canvas class="chth-auth__sonar" aria-hidden="true"></canvas><div class="chth-auth__wash" aria-hidden="true"></div>'
    + `<div class="chth-auth__col"${opts.redirect ? ` data-auth-redirect="${esc(opts.redirect)}"` : ''}>${loginCardHtml(locale, cardOpts)}</div></main>`
    + `${footer}${cookieNoticeHtml(locale, { privacyHref: PRIVACY_URL })}`
    + `${opts.shellJs ? `<script${nonce}>${opts.shellJs}</script>` : ''}<script${nonce}>${SONAR_JS}</script><script${nonce}>${AUTH_PAGE_JS}</script></body></html>`;
}

/** loginPageHtml's inputs, for React: the model of the card (the page chrome is the kit's navbar and footer). */
export const loginPageModel = loginCardModel;

// ---------------------------------------------------------------- link accounts (a card of its own)

/** The "link Google and Telegram" card (state 4.5) as a model. */
export const linkCardModel = (locale, opts = {}) => loginCardModel(locale, { ...opts, state: 'link' });
/** The "link Google and Telegram" card with its head, for a product's own page. */
export const linkCardHtml = (locale, opts = {}) => loginCardHtml(locale, { ...opts, state: 'link' });

// ---------------------------------------------------------------- notification opt-in (states 4.8)

/**
 * Ready-made switch rows for each product, all off. `org` names the café or product in the text.
 * The `name` is the flag the product stores (and sends to CHTH ID).
 * @param {'cafe'|'shop_buyer'|'shop_seller'|'gym'} product
 * @param {Locale} locale
 */
export function notifyRows(product, locale, org = 'CHTH') {
  const rows = {
    cafe: [
      ['allow_transactional', { en: 'Order status', fa: 'وضعیت سفارش', ar: 'حالة الطلب', ru: 'Статус заказа', es: 'Estado del pedido' }, { en: 'Preparing and ready for pickup.', fa: 'در حال آماده‌سازی و آمادهٔ تحویل.', ar: 'قيد التحضير وجاهز للاستلام.', ru: 'Готовится и готов к выдаче.', es: 'Preparando y listo para recoger.' }],
      ['allow_promos', { en: 'Offers from {org}', fa: 'پیشنهادهای {org}', ar: 'عروض {org}', ru: 'Предложения {org}', es: 'Ofertas de {org}' }, { en: 'At most two a week.', fa: 'حداکثر دو بار در هفته.', ar: 'مرتان في الأسبوع كحد أقصى.', ru: 'Не больше двух в неделю.', es: 'Como mucho dos por semana.' }],
    ],
    shop_buyer: [
      ['shop_buyer', { en: 'Order updates', fa: 'به‌روزرسانی سفارش', ar: 'تحديثات الطلب', ru: 'Статусы заказов', es: 'Novedades del pedido' }, { en: 'Paid, shipped and delivered.', fa: 'پرداخت، ارسال و تحویل.', ar: 'الدفع والشحن والتسليم.', ru: 'Оплата, отправка и доставка.', es: 'Pagado, enviado y entregado.' }],
    ],
    shop_seller: [
      ['shop_seller', { en: 'Sales and payouts', fa: 'فروش‌ها و پرداخت‌ها', ar: 'المبيعات والدفعات', ru: 'Продажи и выплаты', es: 'Ventas y pagos' }, { en: 'A message for each sale and payout.', fa: 'برای هر فروش و پرداخت یک پیام.', ar: 'رسالة لكل عملية بيع ودفعة.', ru: 'Сообщение о каждой продаже и выплате.', es: 'Un mensaje por cada venta y pago.' }],
    ],
    gym: [
      ['gym_reminders', { en: 'Workout reminder', fa: 'یادآور تمرین', ar: 'تذكير بالتمرين', ru: 'Напоминание о тренировке', es: 'Recordatorio de entreno' }, { en: 'One message a day, at the time you pick.', fa: 'روزی یک پیام، در زمانی که انتخاب می‌کنید.', ar: 'رسالة واحدة يوميًا في الوقت الذي تختاره.', ru: 'Одно сообщение в день, в выбранное время.', es: 'Un mensaje al día, a la hora que elijas.' }],
    ],
  }[product] ?? [];
  return rows.map(([name, label, hint]) => ({ name, label: fill(label[locale] ?? label.en, { org }), hint: hint[locale] ?? hint.en, checked: false }));
}

/**
 * The opt-in card a product shows after Telegram is linked: one switch per kind of message, all
 * off, a preview of the message and its Mute button. Without a linked Telegram it is one
 * "Link Telegram" button instead. It lives in the product (café receipt or club drawer, Shop
 * account, Gym reminder settings), never on id.chth.wtf/authorize.
 * @param {Locale} locale
 * @param {{ org?: string, caller?: AuthCaller, linked: boolean, handle?: string, rows: { name: string, label: string, hint?: string, checked?: boolean }[], preview?: { text: string, viewLabel?: string, muteLabel?: string }, linkHref?: string, action?: string, fields?: Record<string,string> }} opts
 */
export function notifyOptInCardModel(locale, opts) {
  const t = tr(locale);
  const org = opts.org ?? opts.caller?.org ?? 'CHTH';
  const caller = callerOf({ ...opts.caller, org });
  const vars = { org, bot: AUTH_BOT_USERNAME };
  return {
    locale, caller, linked: !!opts.linked,
    title: opts.linked ? t('notifyTitle') : t('unlinkTitle'),
    sub: opts.linked ? t('notifySub', { handle: opts.handle ?? `@${AUTH_BOT_USERNAME}` }) : t('unlinkSub'),
    action: opts.action ?? '',
    fields: opts.fields ?? {},
    rows: (opts.rows ?? []).map((r) => ({
      name: r.name, label: fill(r.label, vars), hint: r.hint ? fill(r.hint, vars) : null, checked: !!r.checked,
      toastOn: t('toastOn', { label: fill(r.label, vars) }), toastOff: t('toastOff', { label: fill(r.label, vars) }), toastDetail: t('notifyDetail'),
    })),
    preview: opts.preview ? {
      label: t('notifyPreview'), text: opts.preview.text, view: opts.preview.viewLabel ?? t('viewOrder'),
      mute: opts.preview.muteLabel ?? t('mute', vars), muted: t('muted'), bot: `@${AUTH_BOT_USERNAME}`,
    } : null,
    link: { href: opts.linkHref ?? botLink(), label: t('unlinkCta'), hint: t('botHint'), google: false },
  };
}

export function notifyOptInCardHtml(locale, opts) {
  const m = notifyOptInCardModel(locale, opts);
  const head = `<div class="chth-auth__head"><div class="chth-auth__caller"><span class="chth-badge chth-badge--neutral"><span class="chth-badge__dot" aria-hidden="true"></span><span class="chth-auth__host" dir="ltr">${esc(m.caller.host)}</span></span></div>`
    + `<h2 class="chth-auth__title">${esc(m.title)}</h2><p class="chth-auth__sub">${esc(m.sub)}</p></div>`;
  if (!m.linked) {
    return `<div class="chth-auth">${head}<div class="chth-auth__card">`
      + buttonHtml({ label: m.link.label, variant: 'primary', block: true, href: m.link.href, icon: TELEGRAM_SVG, className: 'chth-auth__provider chth-auth__provider--telegram' })
      + `<p class="chth-auth__hint">${esc(m.link.hint)}</p></div></div>`;
  }
  const rows = m.rows.map((r) => `<div class="chth-auth__row" data-toast-on="${esc(r.toastOn)}" data-toast-off="${esc(r.toastOff)}" data-toast-detail="${esc(r.toastDetail)}">`
    + switchHtml({ label: r.label, hint: r.hint ?? undefined, name: r.name, checked: r.checked }) + '</div>').join('');
  const preview = m.preview
    ? `<div class="chth-auth__tg"><p class="chth-auth__tg-label">${esc(m.preview.label)}</p>`
      + `<div class="chth-auth__bubble"><div class="chth-auth__bubble-head"><span class="chth-auth__bubble-mark">${TELEGRAM_SVG}</span><strong dir="ltr">${esc(m.preview.bot)}</strong></div><p>${esc(m.preview.text)}</p>`
      + `<div class="chth-auth__kb">${buttonHtml({ label: m.preview.view, variant: 'secondary', size: 'sm' })}${buttonHtml({ label: m.preview.mute, variant: 'secondary', size: 'sm', attrs: { 'data-auth-mute': m.preview.muted, 'data-auth-mute-label': m.preview.mute } })}</div></div></div>` : '';
  return `<div class="chth-auth">${head}<form class="chth-auth__card" method="post" action="${esc(m.action)}" data-auth-notify>${hidden(m.fields)}<div class="chth-auth__rows">${rows}</div>${preview}</form></div>`;
}

// ---------------------------------------------------------------- account chip

/**
 * The navbar's account chip: "Sign in" when signed out; avatar, name, an optional PRO badge,
 * "Devices and notifications" and "Sign out" when signed in. A kit popover under the avatar.
 * @param {Locale} locale
 * @param {{ user?: { name: string, avatar?: string, handle?: string, pro?: boolean } | null, signInHref?: string, accountHref?: string, signOutAction?: string, id?: string, fields?: Record<string,string> }} [opts]
 */
export function accountMenuModel(locale, opts = {}) {
  const t = tr(locale);
  const u = opts.user ?? null;
  return {
    locale, id: opts.id ?? 'chth-account-menu',
    signedIn: !!u,
    user: u ? { name: u.name, avatar: u.avatar ?? null, handle: u.handle ?? null, pro: !!u.pro } : null,
    signIn: { label: t('signIn'), href: opts.signInHref ?? `${AUTH_ID_ORIGIN}/authorize` },
    devices: { label: t('devices'), href: opts.accountHref ?? `${AUTH_ID_ORIGIN}/` },
    signOut: { label: t('signOut'), action: opts.signOutAction ?? `${AUTH_ID_ORIGIN}/auth/logout`, fields: opts.fields ?? {} },
    proLabel: t('pro'),
  };
}

export function accountMenuHtml(locale, opts = {}) {
  const m = accountMenuModel(locale, opts);
  if (!m.signedIn) {
    return `<a class="chth-nav__icon chth-auth__signin" href="${esc(m.signIn.href)}" aria-label="${esc(m.signIn.label)}" title="${esc(m.signIn.label)}">${ICONS.login}</a>`;
  }
  const u = m.user;
  const content = `<ul class="chth-menu"><li class="chth-auth__menu-who"><strong>${esc(u.name)}</strong>${u.pro ? badgeHtml({ label: m.proLabel, tone: 'accent', solid: true }) : ''}</li>`
    + `<li><a href="${esc(m.devices.href)}">${ICONS.devices}<span>${esc(m.devices.label)}</span></a></li>`
    + `<li><form method="post" action="${esc(m.signOut.action)}">${hidden(m.signOut.fields)}<button type="submit">${ICONS.logout}<span>${esc(m.signOut.label)}</span></button></form></li></ul>`;
  return popoverHtml({
    id: m.id, align: 'end', label: u.name, content, triggerClass: 'chth-nav__icon chth-auth__chip',
    triggerHtml: avatarHtml({ name: u.name, src: u.avatar ?? undefined, size: 'sm' }),
  });
}

// ---------------------------------------------------------------- guest receipt (café)

/**
 * The card on a café's order-tracking screen for a walk-in guest: "Track this order in
 * @chththcbot" (works with no web login, for this order only) and "Save stamps with CHTH".
 * @param {Locale} locale
 * @param {{ deepLink: string, signInHref?: string, org?: string }} opts  `deepLink` is the `ord_<token>` link from /api/cafe-order-link
 */
export function cafeReceiptTelegramCardModel(locale, opts) {
  const t = tr(locale);
  return {
    locale, title: t('receiptTitle'), sub: t('receiptSub'),
    track: { label: t('receiptCta'), href: opts.deepLink },
    save: opts.signInHref ? { label: t('receiptSave'), href: opts.signInHref } : null,
    org: opts.org ?? null,
  };
}

export function cafeReceiptTelegramCardHtml(locale, opts) {
  const m = cafeReceiptTelegramCardModel(locale, opts);
  return `<div class="chth-auth"><div class="chth-auth__card chth-auth__card--flat"><div class="chth-auth__head"><h2 class="chth-auth__title chth-auth__title--sm">${esc(m.title)}</h2><p class="chth-auth__sub">${esc(m.sub)}</p></div>`
    + buttonHtml({ label: m.track.label, variant: 'primary', block: true, href: m.track.href, icon: TELEGRAM_SVG, className: 'chth-auth__provider chth-auth__provider--telegram', attrs: { target: '_blank', rel: 'noopener' } })
    + (m.save ? buttonHtml({ label: m.save.label, variant: 'ghost', block: true, href: m.save.href }) : '') + '</div></div>';
}
