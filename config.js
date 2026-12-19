// ===== এই ফাইলটাই আপনি বদলাবেন =====
window.APP_CONFIG = {
  // Apps Script → Deploy → Web app → URL (শেষে /exec)
  API_URL: 'https://script.google.com/macros/s/AKfycbzmqh8bFlHNzIOHwHw3FYJUuc2A9s9tRd-2qOs8OVbTNZ3DBuIxfW1WQ8xppQvG1A2I/exec',

  GROUPS: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],

  // এন্ট্রির সময় বাছাই করা রেফারেন্স → মেসেজের "মন্তব্য" ঘরে যায় (লিস্ট খালি [] রাখলে ঘরটা লুকিয়ে যাবে)
  REFERENCES: ['হল রেফ.', 'জোন রেফ.', 'হল ডে'],

  // মেসেজের "রক্তদানের কারন" ঘরের সাজেশন ও ডিফল্ট
  PURPOSES: ['অপারেশন', 'থ্যালাসেমিয়া', 'রক্তশূন্যতা', 'ডায়ালাইসিস', 'ক্যান্সার'],
  DEFAULT_PURPOSE: 'অপারেশন',

  // Messenger গ্রুপ। একটা হল হলে বাছাইয়ের ঘর দেখাবে না, একাধিক হলে দেখাবে।
  // link: Messenger গ্রুপ খুলে লিংক কপি করুন (https://www.messenger.com/t/193844...)
  HALLS: [
    { name: 'মাওলানা ভাসানী হল', link: 'https://www.messenger.com/t/1094651846968542' },
    // { name: 'অন্য হল', link: 'https://www.messenger.com/t/PASTE_GROUP_ID' },
  ],

  // Messenger-এ যে মেসেজ যাবে। ব্যবহারযোগ্য:
  // {date} {name} {phone} {group} {faculty} {level} {medium} {manager} {purpose} {room} {comment} {hall}
  MESSAGE_TEMPLATE: [
    'তারিখ: {date}',
    'রক্তদাতা: {name}',
    'মোবাইল: {phone}',
    'রক্তের গ্রুপ: {group}',
    'অনুষদ: {faculty}',
    'লেভেল: {level}',
    'মাধ্যম: {medium}',
    'ম্যানেজ: {manager}',
    'রক্তদানের কারন: {purpose}',
    'রুম নং: {room}',
    'মন্তব্য: {comment}',
  ].join('\n'),
};
