import type { BuyNetwork, OrderRangeKey, PaymentProvider, UsdtOffer } from '../types';

export const ORDER_RANGES: { key: OrderRangeKey; label: string }[] = [
  { key: '1-9', label: '1 - 9' },
  { key: '10-49', label: '10 - 49' },
  { key: '50-99', label: '50 - 99' },
  { key: '100-249', label: '100 - 249' },
  { key: '250-999', label: '250 - 999' },
];

export const BUY_NETWORKS: BuyNetwork[] = ['Binance Pay', 'USDT TRC20', 'USDT BEP20'];

export const PAYMENT_PROVIDERS: PaymentProvider[] = [
  'bKash',
  'Nagad',
  'Rocket',
  'Binance Pay',
  'USDT TRC20',
  'USDT BEP20',
];

export const CHANNEL_HINTS: Record<PaymentProvider, { hintBn: string; hintEn: string }> = {
  bKash: {
    hintBn: 'পার্সোনাল নম্বরে সেন্ড মানি করে TrxID ও আপনার নম্বর দিন',
    hintEn: 'Send money via bKash and enter the TrxID and sender number',
  },
  Nagad: {
    hintBn: 'পার্সোনাল নম্বরে সেন্ড মানি করে TrxID ও আপনার নম্বর দিন',
    hintEn: 'Send money via Nagad and enter the TrxID and sender number',
  },
  Rocket: {
    hintBn: 'সেন্ড মানি করে রেফারেন্স আইডি ও আপনার নম্বর দিন',
    hintEn: 'Send money via Rocket and enter the reference ID and sender number',
  },
  'Binance Pay': {
    hintBn: 'Binance Pay ID-তে নির্দিষ্ট USDT পাঠিয়ে Order ID দিন',
    hintEn: 'Transfer the exact USDT via Binance Pay and paste Order ID',
  },
  'USDT TRC20': {
    hintBn: 'শুধুমাত্র TRON (TRC20) নেটওয়ার্কে USDT পাঠিয়ে TxHash দিন',
    hintEn: 'Send USDT via TRON (TRC20) network only and paste TxHash',
  },
  'USDT BEP20': {
    hintBn: 'শুধুমাত্র BNB Smart Chain (BEP20) নেটওয়ার্কে USDT পাঠান',
    hintEn: 'Send USDT via BNB Smart Chain (BEP20) network only',
  },
};

export const USDT_OFFERS: UsdtOffer[] = [
  // USDT Task: 1 - 9 (matches screenshot 1: 7.00 USDT @ 3.00% and 9.00 USDT @ 7.82% first!)
  {
    id: 'task_7',
    category: 'usdt_task',
    rangeKey: '1-9',
    provider: 'Binance',
    amount: 7.0,
    profit: 0.21,
    rewardRate: 3.0,
    settlementMins: 15,
    verifiedMerchant: 'Binance',
  },
  {
    id: 'task_9',
    category: 'usdt_task',
    rangeKey: '1-9',
    provider: 'Binance',
    amount: 9.0,
    profit: 0.7,
    rewardRate: 7.82,
    settlementMins: 15,
    verifiedMerchant: 'Binance',
  },
  {
    id: 'task_5',
    category: 'usdt_task',
    rangeKey: '1-9',
    provider: 'Binance',
    amount: 5.0,
    profit: 0.22,
    rewardRate: 4.4,
    settlementMins: 15,
    verifiedMerchant: 'Binance',
  },
  // USDT Task: 10 - 49
  {
    id: 'task_15',
    category: 'usdt_task',
    rangeKey: '10-49',
    provider: 'Binance',
    amount: 15.0,
    profit: 0.68,
    rewardRate: 4.53,
    settlementMins: 15,
    verifiedMerchant: 'Binance',
  },
  {
    id: 'task_28',
    category: 'usdt_task',
    rangeKey: '10-49',
    provider: 'OKX',
    amount: 28.0,
    profit: 1.54,
    rewardRate: 5.5,
    settlementMins: 15,
    verifiedMerchant: 'OKX',
  },
  {
    id: 'task_45',
    category: 'usdt_task',
    rangeKey: '10-49',
    provider: 'Binance',
    amount: 45.0,
    profit: 2.93,
    rewardRate: 6.51,
    settlementMins: 15,
    verifiedMerchant: 'Binance',
  },
  // USDT Task: 50 - 99
  {
    id: 'task_55',
    category: 'usdt_task',
    rangeKey: '50-99',
    provider: 'Binance',
    amount: 55.0,
    profit: 3.58,
    rewardRate: 6.5,
    settlementMins: 15,
    verifiedMerchant: 'Binance',
  },
  {
    id: 'task_82',
    category: 'usdt_task',
    rangeKey: '50-99',
    provider: 'Bybit',
    amount: 82.0,
    profit: 5.9,
    rewardRate: 7.2,
    settlementMins: 15,
    verifiedMerchant: 'Bybit',
  },
  // USDT Task: 100 - 249
  {
    id: 'task_120',
    category: 'usdt_task',
    rangeKey: '100-249',
    provider: 'Binance',
    amount: 120.0,
    profit: 9.0,
    rewardRate: 7.5,
    settlementMins: 15,
    verifiedMerchant: 'Binance',
  },
  {
    id: 'task_200',
    category: 'usdt_task',
    rangeKey: '100-249',
    provider: 'OKX',
    amount: 200.0,
    profit: 16.0,
    rewardRate: 8.0,
    settlementMins: 15,
    verifiedMerchant: 'OKX',
  },
  // USDT Task: 250 - 999
  {
    id: 'task_350',
    category: 'usdt_task',
    rangeKey: '250-999',
    provider: 'Binance',
    amount: 350.0,
    profit: 29.75,
    rewardRate: 8.5,
    settlementMins: 20,
    verifiedMerchant: 'Binance',
  },
  {
    id: 'task_600',
    category: 'usdt_task',
    rangeKey: '250-999',
    provider: 'Bybit',
    amount: 600.0,
    profit: 55.2,
    rewardRate: 9.2,
    settlementMins: 25,
    verifiedMerchant: 'Bybit',
  },
  // Direct USDT tab offers
  {
    id: 'usdt_5',
    category: 'usdt',
    rangeKey: '1-9',
    provider: 'Binance',
    amount: 5.0,
    profit: 0.1,
    rewardRate: 2.0,
    settlementMins: 15,
    verifiedMerchant: 'Binance Direct',
  },
  {
    id: 'usdt_8',
    category: 'usdt',
    rangeKey: '1-9',
    provider: 'OKX',
    amount: 8.0,
    profit: 0.2,
    rewardRate: 2.5,
    settlementMins: 15,
    verifiedMerchant: 'OKX Direct',
  },
  {
    id: 'usdt_25',
    category: 'usdt',
    rangeKey: '10-49',
    provider: 'Binance',
    amount: 25.0,
    profit: 0.75,
    rewardRate: 3.0,
    settlementMins: 15,
    verifiedMerchant: 'Binance Direct',
  },
  {
    id: 'usdt_75',
    category: 'usdt',
    rangeKey: '50-99',
    provider: 'Bybit',
    amount: 75.0,
    profit: 2.63,
    rewardRate: 3.5,
    settlementMins: 15,
    verifiedMerchant: 'Bybit Direct',
  },
  {
    id: 'usdt_150',
    category: 'usdt',
    rangeKey: '100-249',
    provider: 'Binance',
    amount: 150.0,
    profit: 6.0,
    rewardRate: 4.0,
    settlementMins: 15,
    verifiedMerchant: 'Binance Direct',
  },
  {
    id: 'usdt_500',
    category: 'usdt',
    rangeKey: '250-999',
    provider: 'Binance',
    amount: 500.0,
    profit: 22.5,
    rewardRate: 4.5,
    settlementMins: 20,
    verifiedMerchant: 'Binance Direct',
  },
];

export const QUICK_SUPPORT_TOPICS = {
  bn: [
    'আমার USDT অর্ডার এখনো অপেক্ষমান',
    'জমা (Deposit) ভেরিফাই করতে চাই',
    'উত্তোলন (Withdraw) সময় কতক্ষণ?',
  ],
  en: [
    'My USDT order is still pending',
    'Please verify my deposit request',
    'How long do withdrawals take?',
  ],
};

export const FAQ_ITEMS = {
  bn: [
    {
      q: 'ক্রয় অর্ডার নিলে ব্যালেন্স কখন যোগ হবে?',
      a: '"ক্রয় অর্ডার নিন" ট্যাপ করার পর নির্দিষ্ট ১৫ মিনিটের মধ্যে Binance Pay / TRC20 / BEP20-তে সঠিক পরিমাণ USDT পাঠিয়ে আপনার প্রেরকের UID ও TxID জমা দিন। অ্যাডমিন যাচাই করে অনুমোদন দিলেই মূল USD ও মুনাফা আপনার ওয়ালেটে যুক্ত হবে।',
    },
    {
      q: 'কিভাবে নতুন একাউন্টে ওয়েলকাম বোনাস পাব?',
      a: 'ইমেইল ও পাসওয়ার্ড দিয়ে নিবন্ধন এবং ইমেইল যাচাই সম্পন্ন করলেই স্বয়ংক্রিয়ভাবে ৫.৫০ USD ওয়েলকাম বোনাস আপনার ওয়ালেটে যুক্ত হয়ে যায়।',
    },
    {
      q: 'ভুলে অর্ডার নিয়ে ফেললে কী করব?',
      a: 'পেমেন্ট প্রমাণ জমা দেওয়ার আগে যেকোনো সময় অর্ডার চেকআউট স্ক্রিন বা "সব অর্ডার" তালিকা থেকে "অর্ডার বাতিল করুন" বাটনে ট্যাপ করে অর্ডার বাতিল করতে পারবেন।',
    },
    {
      q: 'কিভাবে টাকা উত্তোলন (Withdraw) করব?',
      a: 'প্রথমে "আমার > অ্যাড পেমেন্ট মাধ্যম" থেকে আপনার bKash, Nagad, Rocket, Binance Pay বা USDT ঠিকানা যুক্ত করুন। এরপর ওয়ালেট থেকে উত্তোলন অনুরোধ পাঠালে অ্যাডমিন যাচাই করে পাঠিয়ে দেবেন।',
    },
    {
      q: 'MyTeam রেফারেল কোড কিভাবে ব্যবহার করব?',
      a: '"আমার > MyTeam" থেকে আপনার ইউনিক কোড বা লিংক কপি করে বন্ধুদের শেয়ার করুন। তারা নিবন্ধনের সময় কোডটি বসালে আপনার টিম সংখ্যা বৃদ্ধি পাবে।',
    },
  ],
  en: [
    {
      q: 'When is balance credited after taking a buy order?',
      a: 'After tapping Take Buy Order, transfer the exact USDT amount via Binance Pay, TRC20, or BEP20 within 15 minutes and submit your sender UID and TxID/Order ID. Once an admin verifies and approves it, both the principal USD and reward profit are credited to your wallet.',
    },
    {
      q: 'How do I receive the welcome bonus?',
      a: 'Registering for the first time automatically credits a 5.50 USD welcome bonus to your available balance.',
    },
    {
      q: 'What if I opened a buy order by mistake?',
      a: 'Before submitting payment proof, tap Cancel Order anytime from the payment checkout sheet or All Orders list.',
    },
    {
      q: 'How do withdrawals work?',
      a: 'Save your bKash, Nagad, Rocket, Binance Pay, or USDT wallet address under Me > Add Payment Method, then submit a withdrawal request from the Wallet tab. Pending withdrawals can be cancelled for a refund prior to admin approval.',
    },
    {
      q: 'How does MyTeam referral tracking work?',
      a: 'Copy your invite code or shareable link from Me > MyTeam. When a new member enters your code during registration, your invited member count increments automatically.',
    },
  ],
};
