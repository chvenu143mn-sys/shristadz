import "dotenv/config";
import { PrismaClient } from "./generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
});
const prisma = new PrismaClient({ adapter });

const categories = [
  { name: "Fashion & Style", slug: "fashion", icon: "👗" },
  { name: "Beauty & Skincare", slug: "beauty", icon: "💄" },
  { name: "Tech & Gadgets", slug: "tech", icon: "📱" },
  { name: "Home & Decor", slug: "home", icon: "🏠" },
  { name: "Fitness & Wellness", slug: "fitness", icon: "💪" },
];

const users = [
  {
    email: "alex@creator.com",
    username: "alexstyle",
    name: "Alex Chen",
    password: "password123",
    role: "CREATOR",
    bio: "Fashion enthusiast sharing daily looks 👗",
    image: "https://api.dicebear.com/7.x/avataaars/svg?seed=alex",
    isVerified: true,
    creatorProfile: {
      displayName: "Alex Style",
      tagline: "Your daily dose of fashion inspo",
      category: "fashion",
      socialLinks: '{"instagram": "@alexstyle", "tiktok": "@alexstyle"}',
    },
  },
  {
    email: "maya@creator.com",
    username: "mayabeauty",
    name: "Maya Patel",
    password: "password123",
    role: "CREATOR",
    bio: "Skincare routines & honest reviews ✨",
    image: "https://api.dicebear.com/7.x/avataaars/svg?seed=maya",
    isVerified: true,
    creatorProfile: {
      displayName: "Maya Beauty",
      tagline: "Glow up with me",
      category: "beauty",
      socialLinks: '{"instagram": "@mayabeauty", "youtube": "MayaBeauty"}',
    },
  },
  {
    email: "techreview@brand.com",
    username: "techpro",
    name: "TechPro Reviews",
    password: "password123",
    role: "BRAND",
    bio: "Latest gadgets reviewed",
    image: "https://api.dicebear.com/7.x/avataaars/svg?seed=techpro",
    isVerified: true,
    brandProfile: {
      brandName: "TechPro",
      description: "Honest tech reviews and comparisons",
      website: "https://techpro.example.com",
      logo: "https://api.dicebear.com/7.x/avataaars/svg?seed=techpro",
      category: "tech",
    },
  },
  {
    email: "homebrand@brand.com",
    username: "homestyle",
    name: "HomeStyle Co",
    password: "password123",
    role: "BRAND",
    bio: "Transform your space 🏠",
    image: "https://api.dicebear.com/7.x/avataaars/svg?seed=homestyle",
    isVerified: true,
    brandProfile: {
      brandName: "HomeStyle",
      description: "Curated home decor for modern living",
      website: "https://homestyle.example.com",
      logo: "https://api.dicebear.com/7.x/avataaars/svg?seed=homestyle",
      category: "home",
    },
  },
  {
    email: "fitness@creator.com",
    username: "fitlife",
    name: "Jordan Fit",
    password: "password123",
    role: "CREATOR",
    bio: "Workout tips & healthy living 💪",
    image: "https://api.dicebear.com/7.x/avataaars/svg?seed=jordan",
    isVerified: false,
    creatorProfile: {
      displayName: "FitLife Jordan",
      tagline: "Stronger every day",
      category: "fitness",
      socialLinks: '{"instagram": "@fitlife", "tiktok": "@fitlifejordan"}',
    },
  },
];

const videos = [
  {
    title: "Summer Capsule Wardrobe: 10 Pieces, 30 Outfits",
    description: "Building a versatile summer wardrobe doesn't have to be complicated. Here are my 10 essential pieces that create 30+ different looks.",
    videoUrl: "https://assets.mixkit.co/videos/preview/mixkit-woman-walking-on-the-beach-33106-large.mp4",
    thumbnailUrl: "https://images.unsplash.com/photo-1483985988355-763728e1935b?w=400&h=700&fit=crop",
    duration: 45,
    category: "fashion",
    creatorEmail: "alex@creator.com",
    products: [
      { title: "Linen Blend Blazer", price: "$89", url: "https://example.com/blazer", imageUrl: "https://images.unsplash.com/photo-1591047139829-d91aecb6caea?w=200", isAffiliate: true },
      { title: "High-Waisted Trousers", price: "$55", url: "https://example.com/trousers", imageUrl: "https://images.unsplash.com/photo-1594938298603-c8148c4dae35?w=200", isAffiliate: true },
      { title: "Silk Camisole Set", price: "$120", url: "https://example.com/camisole", imageUrl: "https://images.unsplash.com/photo-1596755094514-f87e34085b2c?w=200", isAffiliate: true },
    ],
  },
  {
    title: "My Holy Grail Skincare Routine (AM & PM)",
    description: "After years of trial and error, here's the routine that finally cleared my skin. All products linked below!",
    videoUrl: "https://assets.mixkit.co/videos/preview/mixkit-woman-applying-face-cream-33105-large.mp4",
    thumbnailUrl: "https://images.unsplash.com/photo-1556228720-195a672e8a03?w=400&h=700&fit=crop",
    duration: 62,
    category: "beauty",
    creatorEmail: "maya@creator.com",
    products: [
      { title: "Gentle Cleanser", price: "$24", url: "https://example.com/cleanser", imageUrl: "https://images.unsplash.com/photo-1556228720-195a672e8a03?w=200", isAffiliate: true },
      { title: "Vitamin C Serum", price: "$42", url: "https://example.com/vitamin-c", imageUrl: "https://images.unsplash.com/photo-1620916566398-79f6e23a7c1e?w=200", isAffiliate: true },
      { title: "Moisturizer SPF 30", price: "$38", url: "https://example.com/moisturizer", imageUrl: "https://images.unsplash.com/photo-1571781926291-c477ef883d8?w=200", isAffiliate: true },
    ],
  },
  {
    title: "iPhone 15 Pro vs Samsung S24 Ultra: Camera Battle",
    description: "Putting the two flagship cameras head-to-head in real-world scenarios. Which one wins for content creators?",
    videoUrl: "https://assets.mixkit.co/videos/preview/mixkit-man-using-a-smartphone-33104-large.mp4",
    thumbnailUrl: "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=400&h=700&fit=crop",
    duration: 120,
    category: "tech",
    creatorEmail: "techreview@brand.com",
    products: [
      { title: "iPhone 15 Pro 256GB", price: "$999", url: "https://example.com/iphone15pro", imageUrl: "https://images.unsplash.com/photo-1592750475338-74b7b21085ab?w=200", isAffiliate: true },
      { title: "Samsung S24 Ultra 512GB", price: "$1299", url: "https://example.com/s24ultra", imageUrl: "https://images.unsplash.com/photo-1610945415295-d9bbf067e59c?w=200", isAffiliate: true },
    ],
  },
  {
    title: "Small Apartment Makeover: Budget-Friendly Tips",
    description: "Transformed my 500sqft studio for under $2000. Space-saving furniture, lighting tricks, and decor hacks.",
    videoUrl: "https://assets.mixkit.co/videos/preview/mixkit-interior-of-a-modern-apartment-33103-large.mp4",
    thumbnailUrl: "https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=400&h=700&fit=crop",
    duration: 95,
    category: "home",
    creatorEmail: "homebrand@brand.com",
    products: [
      { title: "Modular Sofa", price: "$699", url: "https://example.com/sofa", imageUrl: "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=200", isAffiliate: true },
      { title: "Wall-Mounted Desk", price: "$189", url: "https://example.com/desk", imageUrl: "https://images.unsplash.com/photo-1593640408182-31c70c8268f5?w=200", isAffiliate: true },
      { title: "LED Strip Lights", price: "$25", url: "https://example.com/led", imageUrl: "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?w=200", isAffiliate: true },
    ],
  },
  {
    title: "15 Min Full Body HIIT (No Equipment)",
    description: "Quick, effective, no excuses. Perfect for busy mornings or travel. Modifications shown for all levels.",
    videoUrl: "https://assets.mixkit.co/videos/preview/mixkit-woman-doing-exercise-at-home-33102-large.mp4",
    thumbnailUrl: "https://images.unsplash.com/photo-1571019614242-c5c5dee9f50b?w=400&h=700&fit=crop",
    duration: 900,
    category: "fitness",
    creatorEmail: "fitness@creator.com",
    products: [
      { title: "Resistance Bands Set", price: "$22", url: "https://example.com/bands", imageUrl: "https://images.unsplash.com/photo-1584720951118-9623e2d5e3b2?w=200", isAffiliate: true },
      { title: "Yoga Mat", price: "$35", url: "https://example.com/mat", imageUrl: "https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?w=200", isAffiliate: true },
    ],
  },
  {
    title: "Thrift Flip: $5 Vintage Jacket → Runway Look",
    description: "Found this gem at a thrift store for $5. Watch me transform it into a statement piece!",
    videoUrl: "https://assets.mixkit.co/videos/preview/mixkit-woman-walking-in-the-city-33101-large.mp4",
    thumbnailUrl: "https://images.unsplash.com/photo-1523170335258-f5ed11844a49?w=400&h=700&fit=crop",
    duration: 78,
    category: "fashion",
    creatorEmail: "alex@creator.com",
    products: [
      { title: "Fabric Paint Set", price: "$18", url: "https://example.com/fabric-paint", imageUrl: "https://images.unsplash.com/photo-1513364776144-60967b0f800f?w=200", isAffiliate: true },
      { title: "Iron-On Patches", price: "$12", url: "https://example.com/patches", imageUrl: "https://images.unsplash.com/photo-1584030373284-6099c4d880ab?w=200", isAffiliate: true },
    ],
  },
  {
    title: "Drugstore vs High-End: Foundation Showdown",
    description: "Testing 5 drugstore foundations against 5 luxury ones. Can you tell the difference? Results might surprise you.",
    videoUrl: "https://assets.mixkit.co/videos/preview/mixkit-woman-applying-makeup-33100-large.mp4",
    thumbnailUrl: "https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?w=400&h=700&fit=crop",
    duration: 180,
    category: "beauty",
    creatorEmail: "maya@creator.com",
    products: [
      { title: "Maybelline Fit Me", price: "$8", url: "https://example.com/fitme", imageUrl: "https://images.unsplash.com/photo-1586495777744-4413f21062fa?w=200", isAffiliate: true },
      { title: "Fenty Beauty Pro Filt'r", price: "$36", url: "https://example.com/fenty", imageUrl: "https://images.unsplash.com/photo-1586495777744-4413f21062fa?w=200", isAffiliate: true },
      { title: "L'Oréal True Match", price: "$11", url: "https://example.com/truematch", imageUrl: "https://images.unsplash.com/photo-1586495777744-4413f21062fa?w=200", isAffiliate: true },
    ],
  },
  {
    title: "Best Wireless Earbuds 2024 Under $100",
    description: "Tested 12 pairs of budget wireless earbuds. Here are the top 3 for sound quality, battery, and comfort.",
    videoUrl: "https://assets.mixkit.co/videos/preview/mixkit-man-listening-to-music-33099-large.mp4",
    thumbnailUrl: "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=400&h=700&fit=crop",
    duration: 240,
    category: "tech",
    creatorEmail: "techreview@brand.com",
    products: [
      { title: "Soundcore Liberty 4", price: "$99", url: "https://example.com/liberty4", imageUrl: "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=200", isAffiliate: true },
      { title: "EarFun Air Pro 3", price: "$79", url: "https://example.com/earfun", imageUrl: "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=200", isAffiliate: true },
      { title: "1More ComfoBuds Mini", price: "$59", url: "https://example.com/1more", imageUrl: "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=200", isAffiliate: true },
    ],
  },
];

async function main() {
  console.log("🌱 Seeding database...");

  // Create categories
  for (const cat of categories) {
    await prisma.category.upsert({
      where: { slug: cat.slug },
      update: cat,
      create: cat,
    });
  }
  console.log("✅ Categories created");

  // Create users
  const createdUsers: Record<string, string> = {};
  for (const u of users) {
    const passwordHash = await bcrypt.hash(u.password, 12);
    const { creatorProfile, brandProfile, password, ...userData } = u;

    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: { ...userData, passwordHash },
      create: { ...userData, passwordHash },
    });
    createdUsers[u.email] = user.id;

    if (creatorProfile) {
      const category = await prisma.category.findUnique({ where: { slug: creatorProfile.category } });
      const { category: _, ...profileData } = creatorProfile;
      await prisma.creatorProfile.upsert({
        where: { userId: user.id },
        update: { ...profileData, categoryId: category!.id },
        create: { userId: user.id, ...profileData, categoryId: category!.id },
      });
    }

    if (brandProfile) {
      const category = await prisma.category.findUnique({ where: { slug: brandProfile.category } });
      const { category: _, ...profileData } = brandProfile;
      await prisma.brandProfile.upsert({
        where: { userId: user.id },
        update: { ...profileData, categoryId: category!.id },
        create: { userId: user.id, ...profileData, categoryId: category!.id },
      });
    }
  }
  console.log("✅ Users created");

  // Create videos
  for (const v of videos) {
    const creatorId = createdUsers[v.creatorEmail];
    const category = await prisma.category.findUnique({ where: { slug: v.category } });

    const video = await prisma.video.create({
      data: {
        creatorId,
        title: v.title,
        description: v.description,
        videoUrl: v.videoUrl,
        thumbnailUrl: v.thumbnailUrl,
        duration: v.duration,
        categoryId: category!.id,
        status: "PUBLISHED",
        contentType: "REVIEW",
        products: {
          create: v.products.map((p) => ({
            title: p.title,
            url: p.url,
            price: p.price,
            imageUrl: p.imageUrl,
            isAffiliate: p.isAffiliate,
          })),
        },
      },
    });
    console.log(`✅ Video created: ${video.title}`);
  }

  // Create some follows
  const alexId = createdUsers["alex@creator.com"];
  const mayaId = createdUsers["maya@creator.com"];
  const jordanId = createdUsers["fitness@creator.com"];

  await prisma.follow.upsert({
    where: { followerId_followingId: { followerId: alexId, followingId: mayaId } },
    update: {},
    create: { followerId: alexId, followingId: mayaId },
  });
  await prisma.follow.upsert({
    where: { followerId_followingId: { followerId: mayaId, followingId: alexId } },
    update: {},
    create: { followerId: mayaId, followingId: alexId },
  });
  await prisma.follow.upsert({
    where: { followerId_followingId: { followerId: jordanId, followingId: alexId } },
    update: {},
    create: { followerId: jordanId, followingId: alexId },
  });

  // Update follower/following counts
  await prisma.user.update({ where: { id: alexId }, data: { followerCount: 2, followingCount: 1 } });
  await prisma.user.update({ where: { id: mayaId }, data: { followerCount: 1, followingCount: 1 } });
  await prisma.user.update({ where: { id: jordanId }, data: { followerCount: 0, followingCount: 1 } });

  console.log("✅ Follows created");
  console.log("🎉 Seeding complete!");
}

main()
  .catch((e) => {
    console.error("❌ Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });