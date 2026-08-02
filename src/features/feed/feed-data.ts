import type { Brand, Creator, Product, VideoPost, Comment, Category } from "@/types";

const u = (id: string, w = 800, h = 800) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&h=${h}&q=80`;

export const categories: Category[] = [
  { id: "all", label: "For You" },
  { id: "tech", label: "Tech" },
  { id: "home", label: "Home" },
  { id: "fashion", label: "Fashion" },
  { id: "beauty", label: "Beauty" },
  { id: "fitness", label: "Fitness" },
  { id: "food", label: "Food" },
  { id: "travel", label: "Travel" },
];

export const creators: Record<string, Creator> = {
  maya: {
    id: "c1",
    username: "mayabuilds",
    displayName: "Maya Chen",
    avatarUrl: u("photo-1531123897727-8f129e1688ce", 200, 200),
    verified: true,
    followers: "248K",
    following: "312",
    bio: "Industrial designer. I test products so you don't have to. NYC to Tokyo.",
    socialLinks: [
      { label: "Website", url: "https://mayabuilds.example" },
      { label: "YouTube", url: "https://youtube.com/@mayabuilds" },
    ],
  },
  leo: {
    id: "c2",
    username: "leo.gear",
    displayName: "Leo Tanaka",
    avatarUrl: u("photo-1500648767791-00dcc994a43e", 200, 200),
    verified: true,
    followers: "1.2M",
    following: "84",
    bio: "Former hardware engineer. Reviews that respect your wallet.",
    socialLinks: [{ label: "Website", url: "https://leo.gear" }],
  },
  pri: {
    id: "c3",
    username: "pri.kitchen",
    displayName: "Priya Rao",
    avatarUrl: u("photo-1438761681033-6461ffad8d80", 200, 200),
    verified: false,
    followers: "86K",
    following: "540",
    bio: "Home cook. Knives, pans, and the occasional gadget.",
    socialLinks: [{ label: "Instagram", url: "https://instagram.com/pri.kitchen" }],
  },
  jules: {
    id: "c4",
    username: "juleswears",
    displayName: "Jules Martin",
    avatarUrl: u("photo-1492562080023-ab3db95bfbce", 200, 200),
    verified: true,
    followers: "412K",
    following: "201",
    bio: "Sustainable wardrobe, one fit at a time. Berlin.",
    socialLinks: [{ label: "Shop", url: "https://juleswears.example" }],
  },
};

export const brands: Record<string, Brand> = {
  google: {
    id: "b1",
    name: "Google",
    logoUrl: u("photo-1611162617474-5b21e879e113", 200, 200),
    bannerUrl: u("photo-1573804639127-7156a8d0e946", 1080, 400),
    description: "Making technology accessible and useful for everyone.",
    website: "https://store.google.com",
    categories: ["tech", "audio"],
    followers: "12.4M",
    verified: true,
  },
  rovelab: {
    id: "b2",
    name: "Rove Lab",
    logoUrl: u("photo-1517841905240-472988babdf9", 200, 200),
    bannerUrl: u("photo-1521587760476-6c12a4b040da", 1080, 400),
    description: "Everyday carry tools, designed to last a lifetime.",
    website: "https://rovelab.example",
    categories: ["tech", "edc"],
    followers: "248K",
    verified: true,
  },
  misen: {
    id: "b3",
    name: "Misen",
    logoUrl: u("photo-1593618998365-83f5c5e4f986", 200, 200),
    bannerUrl: u("photo-1556909114-f6e7ad7d3136", 1080, 400),
    description: "Better cooking tools, honestly priced. Direct-to-kitchen.",
    website: "https://misen.example",
    categories: ["home", "kitchen"],
    followers: "89K",
    verified: false,
  },
  asket: {
    id: "b4",
    name: "Asket",
    logoUrl: u("photo-1521572163474-6864f9cf17ab", 200, 200),
    bannerUrl: u("photo-1490481651871-ab68de25d43d", 1080, 400),
    description: "Permanent collection. No seasons, no sales, no compromise.",
    website: "https://asket.example",
    categories: ["fashion", "basics"],
    followers: "156K",
    verified: true,
  },
};

export function brandById(id: string): Brand | undefined {
  return Object.values(brands).find((b) => b.id === id);
}

export const products: Record<string, Product> = {
  a15: {
    id: "p1",
    title: "Pixel Buds Pro 2",
    brand: "Google",
    brandId: "b1",
    price: 229,
    compareAtPrice: 279,
    currency: "USD",
    rating: 4.6,
    reviewCount: 3120,
    imageUrl: u("photo-1606220588913-b3aacb4d2f46", 600, 600),
    sourceUrl: "https://store.google.com",
    tags: ["audio", "anc", "wireless"],
    description: "Flagship wireless earbuds with Gemini AI, seamless ANC, and crystal-clear call quality. The gold standard for hands-free listening.",
  },
  oclight: {
    id: "p2",
    title: "OClip Light",
    brand: "Rove Lab",
    brandId: "b2",
    price: 39,
    currency: "USD",
    rating: 4.8,
    reviewCount: 842,
    imageUrl: u("photo-1574169208507-843761448a-b", 600, 600),
    sourceUrl: "https://rovelab.example",
    tags: ["edc", "keychain", "light"],
  },
  mayknife: {
    id: "p3",
    title: 'Mighty Mac Knife 8"',
    brand: "Misen",
    brandId: "b3",
    price: 74,
    compareAtPrice: 98,
    currency: "USD",
    rating: 4.9,
    reviewCount: 5402,
    imageUrl: u("photo-1593618998365-83f5c5e4f986", 600, 600),
    sourceUrl: "https://misen.example",
    tags: ["kitchen", "knife", "chef"],
  },
  linentee: {
    id: "p4",
    title: "Heavyweight Linen Tee",
    brand: "Asket",
    brandId: "b4",
    price: 55,
    currency: "USD",
    rating: 4.7,
    reviewCount: 1280,
    imageUrl: u("photo-1521572163474-6864f9cf17ab", 600, 600),
    sourceUrl: "https://asket.example",
    tags: ["fashion", "linen", "basics"],
  },
  standone: {
    id: "p5",
    title: "One-Piece Laptop Stand",
    brand: "Roam",
    brandId: "b1",
    price: 48,
    currency: "USD",
    rating: 4.5,
    reviewCount: 640,
    imageUrl: u("photo-1517336714731-489689fd1ca8", 600, 600),
    sourceUrl: "https://example",
    tags: ["desk", "stand", "aluminum"],
  },
};

export const feed: VideoPost[] = [
  {
    id: "v1",
    creator: creators.maya,
    product: products.a15,
    caption: "ANC this good at $229 shouldn't be legal. 3 weeks in, here's what holds up.",
    videoUrl: "",
    posterUrl: u("photo-1505740420928-5e560c06d30e", 1080, 1920),
    likes: 18420,
    comments: 312,
    shares: 1240,
    saves: 2890,
    music: "Original audio - mayabuilds",
    category: "tech",
    createdAt: "2h ago",
  },
  {
    id: "v2",
    creator: creators.leo,
    product: products.oclight,
    caption: "The only keychain light worth recommending in 2026. 600 lumens, $39.",
    videoUrl: "",
    posterUrl: u("photo-1517841905240-472988babdf9", 1080, 1920),
    likes: 92400,
    comments: 1820,
    shares: 4100,
    saves: 8200,
    music: "Leo's desk ambient",
    category: "tech",
    createdAt: "5h ago",
  },
  {
    id: "v3",
    creator: creators.pri,
    product: products.mayknife,
    caption: "I've used 40+ chef knives. This $74 one outperforms my $300 Shun. Really.",
    videoUrl: "",
    posterUrl: u("photo-1556909114-f6e7ad7d3136", 1080, 1920),
    likes: 24100,
    comments: 980,
    shares: 2200,
    saves: 5400,
    music: "Kitchen sounds - pri.kitchen",
    category: "home",
    createdAt: "1d ago",
  },
  {
    id: "v4",
    creator: creators.jules,
    product: products.linentee,
    caption: "Wore this 100 times. Here's how the linen actually ages. Spoiler: better.",
    videoUrl: "",
    posterUrl: u("photo-1490481651871-ab68de25d43d", 1080, 1920),
    likes: 31200,
    comments: 410,
    shares: 1800,
    saves: 6100,
    music: "Field recording - Berlin",
    category: "fashion",
    createdAt: "1d ago",
  },
  {
    id: "v5",
    creator: creators.maya,
    product: products.standone,
    caption: "Aluminum, one piece, zero wobble. The desk upgrade you don't know you need.",
    videoUrl: "",
    posterUrl: u("photo-1498050108023-c5249f4df08e", 1080, 1920),
    likes: 14800,
    comments: 224,
    shares: 980,
    saves: 3100,
    music: "Original audio - mayabuilds",
    category: "tech",
    createdAt: "2d ago",
  },
];

export const comments: Record<string, Comment[]> = {
  v1: [
    {
      id: "cm1",
      author: { name: "Devin", handle: "devink", avatarUrl: u("photo-1535713875002-d1a0e087f835", 100, 100) },
      body: "Transparency mode vs AirPods Pro 2?",
      likes: 142,
      createdAt: "1h",
      verified: true,
    },
    {
      id: "cm2",
      author: { name: "Maya Chen", handle: "mayabuilds", avatarUrl: u("photo-1531123897727-8f129e1688ce", 100, 100) },
      body: "Google's is warmer but AirPods pass through voices slightly clearer. Testing Friday.",
      likes: 308,
      createdAt: "55m",
      isCreator: true,
    },
    {
      id: "cm3",
      author: { name: "Sam", handle: "sam.or", avatarUrl: u("photo-1607746882042-9446354fe90a", 100, 100) },
      body: "Ordered. The fit with the small tips is night and day.",
      likes: 41,
      createdAt: "30m",
      replies: [
        {
          id: "cm3r1",
          author: { name: "Maya Chen", handle: "mayabuilds", avatarUrl: u("photo-1531123897727-8f129e1688ce", 100, 100) },
          body: "Let me know how they fit once you try!",
          likes: 12,
          createdAt: "22m",
          isCreator: true,
        },
      ],
    },
  ],
  v2: [
    {
      id: "cm4",
      author: { name: "Alex", handle: "alex.pim", avatarUrl: u("photo-1502685104226-ee32379fefbe", 100, 100) },
      body: "How's the runtime on high?",
      likes: 88,
      createdAt: "2h",
    },
    {
      id: "cm5",
      author: { name: "Leo Tanaka", handle: "leo.gear", avatarUrl: u("photo-1500648767791-00dcc994a43e", 100, 100) },
      body: "45 min on 600 lm, ~8 hrs on low. Charged weekly.",
      likes: 204,
      createdAt: "1h",
      isCreator: true,
    },
  ],
  v3: [
    {
      id: "cm6",
      author: { name: "Noah", handle: "noahcooks", avatarUrl: u("photo-1507003211169-0a1dd7228f2d", 100, 100) },
      body: "Edge retention after a month?",
      likes: 60,
      createdAt: "20h",
    },
    {
      id: "cm7",
      author: { name: "Priya Rao", handle: "pri.kitchen", avatarUrl: u("photo-1438761681033-6461ffad8d80", 100, 100) },
      body: "Honed once a week, still slicing paper. Steel is AEB-L.",
      likes: 132,
      createdAt: "18h",
      isCreator: true,
    },
  ],
};

export const searchResults: VideoPost[] = [...feed].reverse();

export const trendingCreators: Creator[] = [
  creators.leo,
  creators.maya,
  creators.jules,
  creators.pri,
];

export const trendingBrands: Brand[] = [
  brands.google,
  brands.asket,
  brands.rovelab,
  brands.misen,
];

export const trendingSearches: string[] = [
  "ANC earbuds",
  "linen tee",
  "chef knife",
  "keychain light",
  "laptop stand",
];

export const reportReasons: { id: string; label: string; desc: string }[] = [
  { id: "spam", label: "Spam", desc: "Repeated or irrelevant content" },
  { id: "misleading", label: "Misleading content", desc: "False claims about a product" },
  { id: "copyright", label: "Copyright Infringement", desc: "Uses content you own or represent" },
  { id: "counterfeit", label: "Counterfeit product", desc: "Promotes a fake product" },
  { id: "adult", label: "Adult content", desc: "Sexually explicit material" },
  { id: "violence", label: "Violence", desc: "Harmful or dangerous acts" },
  { id: "other", label: "Other", desc: "Something else" },
];

export function creatorById(id: string): Creator | undefined {
  return Object.values(creators).find((c) => c.id === id);
}

export function videosByCreator(creatorId: string): VideoPost[] {
  return feed.filter((v) => v.creator.id === creatorId);
}

export function videosByBrand(brandId: string): VideoPost[] {
  return feed.filter((v) => v.product.brandId === brandId);
}
