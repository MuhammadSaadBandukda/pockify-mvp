import {
  PrismaClient,
  PlatformRole,
  ProductStatus,
  StoreStatus,
} from "@prisma/client";

const prisma = new PrismaClient();

const MASTER_CATEGORIES: Array<{
  name: string;
  slug: string;
  children?: Array<{ name: string; slug: string }>;
}> = [
  {
    name: "Men's Fashion",
    slug: "mens-fashion",
    children: [
      { name: "Shalwar Kameez & Kurtas", slug: "mens-shalwar-kameez" },
      { name: "T-Shirts & Polos", slug: "mens-tshirts-polos" },
      { name: "Footwear", slug: "mens-footwear" },
    ],
  },
  {
    name: "Women's Fashion",
    slug: "womens-fashion",
    children: [
      { name: "Unstitched Lawn & Pret", slug: "womens-lawn-pret" },
      { name: "Abayas & Modest Wear", slug: "womens-abayas" },
      { name: "Bags & Accessories", slug: "womens-bags-accessories" },
    ],
  },
  {
    name: "Electronics & Gadgets",
    slug: "electronics-gadgets",
    children: [
      { name: "Audio & Earbuds", slug: "audio-earbuds" },
      { name: "Mobile Accessories", slug: "mobile-accessories" },
      { name: "Smartwatches", slug: "smartwatches" },
    ],
  },
  {
    name: "Home & Living",
    slug: "home-living",
    children: [
      { name: "Bedding & Textiles", slug: "bedding-textiles" },
      { name: "Kitchen & Dining", slug: "kitchen-dining" },
    ],
  },
  {
    name: "Beauty & Personal Care",
    slug: "beauty-personal-care",
    children: [
      { name: "Skincare", slug: "skincare" },
      { name: "Fragrances & Attar", slug: "fragrances-attar" },
    ],
  },
  {
    name: "Sports & Fitness",
    slug: "sports-fitness",
    children: [
      { name: "Cricket Gear", slug: "cricket-gear" },
      { name: "Gym & Training", slug: "gym-training" },
    ],
  },
];

async function ensureProductSeed(params: {
  storeId: string;
  masterCategoryId: string;
  title: string;
  slug: string;
  description: string;
  searchTags: string[];
  basePricePkr: number;
  compareAtPricePkr: number | null;
  status: ProductStatus;
  aiEnabled: boolean;
  ratingAvg: number;
  reviewCount: number;
  imageUrl: string;
  variants: Array<{
    optionName: string | null;
    optionValue: string | null;
    sku: string;
    pricePkr: number;
    stockQuantity: number;
    isDefault: boolean;
  }>;
}) {
  const product = await prisma.product.upsert({
    where: {
      storeId_slug: { storeId: params.storeId, slug: params.slug },
    },
    update: {
      title: params.title,
      status: params.status,
      aiEnabled: params.aiEnabled,
    },
    create: {
      storeId: params.storeId,
      masterCategoryId: params.masterCategoryId,
      title: params.title,
      slug: params.slug,
      description: params.description,
      searchTags: params.searchTags,
      basePricePkr: params.basePricePkr,
      compareAtPricePkr: params.compareAtPricePkr,
      status: params.status,
      aiEnabled: params.aiEnabled,
      lowStockThreshold: 5,
      ratingAvg: params.ratingAvg,
      reviewCount: params.reviewCount,
    },
  });

  const existingVariants = await prisma.productVariant.count({
    where: { productId: product.id },
  });
  if (existingVariants === 0) {
    await prisma.productVariant.createMany({
      data: params.variants.map((v) => ({
        productId: product.id,
        storeId: params.storeId,
        ...v,
      })),
    });
  }

  const existingImages = await prisma.productImage.count({
    where: { productId: product.id },
  });
  if (existingImages === 0) {
    await prisma.productImage.create({
      data: {
        productId: product.id,
        storeId: params.storeId,
        url: params.imageUrl,
        isCover: true,
        sortOrder: 0,
      },
    });
  }

  return product;
}

async function main() {
  console.log("Seeding Pockify MVP database...");

  const categoryBySlug = new Map<string, string>();
  let order = 1;

  for (const cat of MASTER_CATEGORIES) {
    const parent = await prisma.masterCategory.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, sortOrder: order++ },
      create: { name: cat.name, slug: cat.slug, sortOrder: order - 1 },
    });
    categoryBySlug.set(parent.slug, parent.id);

    if (cat.children) {
      for (const child of cat.children) {
        const sub = await prisma.masterCategory.upsert({
          where: { slug: child.slug },
          update: { name: child.name, parentId: parent.id, sortOrder: order++ },
          create: {
            name: child.name,
            slug: child.slug,
            parentId: parent.id,
            sortOrder: order - 1,
          },
        });
        categoryBySlug.set(sub.slug, sub.id);
      }
    }
  }

  await prisma.user.upsert({
    where: { email: "admin@pockify.aclclouds.online" },
    update: { platformRole: PlatformRole.SUPER_ADMIN },
    create: {
      authProviderId: "seed-super-admin",
      email: "admin@pockify.aclclouds.online",
      fullName: "Pockify Super Admin",
      phone: "03001234567",
      platformRole: PlatformRole.SUPER_ADMIN,
    },
  });

  const merchant = await prisma.user.upsert({
    where: { email: "merchant@pockify.aclclouds.online" },
    update: {},
    create: {
      authProviderId: "seed-demo-merchant",
      email: "merchant@pockify.aclclouds.online",
      fullName: "Bilal Ahmed",
      phone: "03211234567",
      platformRole: PlatformRole.USER,
    },
  });

  // Store 1: UrbanWear Lahore (ACTIVE + AI Verified)
  const urbanwear = await prisma.store.upsert({
    where: { slug: "urbanwear" },
    update: { status: StoreStatus.ACTIVE, aiVerified: true },
    create: {
      ownerUserId: merchant.id,
      name: "UrbanWear Lahore",
      slug: "urbanwear",
      status: StoreStatus.ACTIVE,
      aiVerified: true,
      allowGuestCheckout: true,
      flatShippingFeePkr: 200,
      city: "Lahore",
      primaryColor: "#0f766e",
      bio: "Everyday Pakistani streetwear and breathable cotton essentials.",
      contactInfo: "WhatsApp / Call: 0321-1234567 | Gulberg III, Lahore",
      returnPolicy: "7-day easy size exchange on unworn items with tags.",
      shippingPolicy: "Flat PKR 200 nationwide Cash on Delivery (2-4 working days).",
      ratingAvg: 4.8,
      reviewCount: 12,
      fulfillmentRate: 98.5,
    },
  });

  // Store 2: Karachi Tech Hub (ACTIVE + AI Verified — enables multi-merchant comparison!)
  const karachitech = await prisma.store.upsert({
    where: { slug: "karachitech" },
    update: { status: StoreStatus.ACTIVE, aiVerified: true },
    create: {
      ownerUserId: merchant.id,
      name: "Karachi Tech Hub",
      slug: "karachitech",
      status: StoreStatus.ACTIVE,
      aiVerified: true,
      allowGuestCheckout: true,
      flatShippingFeePkr: 150,
      city: "Karachi",
      primaryColor: "#1d4ed8",
      bio: "Authentic earbuds, smartwatches, and mobile accessories with COD across Pakistan.",
      contactInfo: "Call: 0301-9876543 | Saddar, Karachi",
      returnPolicy: "7-day replacement warranty for manufacturing defects.",
      shippingPolicy: "Flat PKR 150 Cash on Delivery across Pakistan.",
      ratingAvg: 4.6,
      reviewCount: 19,
      fulfillmentRate: 96.0,
    },
  });

  // Store 3: Paused Demo Store (SUSPENDED — verifies unavailable page & MCP exclusion)
  await prisma.store.upsert({
    where: { slug: "pausedshop" },
    update: { status: StoreStatus.SUSPENDED, aiVerified: false },
    create: {
      ownerUserId: merchant.id,
      name: "Paused Demo Store",
      slug: "pausedshop",
      status: StoreStatus.SUSPENDED,
      aiVerified: false,
      allowGuestCheckout: true,
      flatShippingFeePkr: 250,
      city: "Karachi",
      primaryColor: "#64748b",
      bio: "Demo suspended store used to verify unavailable notices and MCP exclusion.",
    },
  });

  const polosCat = categoryBySlug.get("mens-tshirts-polos");
  const kurtaCat = categoryBySlug.get("mens-shalwar-kameez");
  const earbudsCat = categoryBySlug.get("audio-earbuds");

  if (polosCat) {
    await ensureProductSeed({
      storeId: urbanwear.id,
      masterCategoryId: polosCat,
      title: "Classic Breathable Cotton Polo",
      slug: "classic-cotton-kurta-tee",
      description:
        "100% combed Pakistani cotton polo designed for Lahore and Karachi summers.",
      searchTags: ["polo", "cotton", "summer", "garmi", "mens shirt", "lahore"],
      basePricePkr: 2499,
      compareAtPricePkr: 1999,
      status: ProductStatus.PUBLISHED,
      aiEnabled: true,
      ratingAvg: 4.8,
      reviewCount: 12,
      imageUrl:
        "https://images.unsplash.com/photo-1586363104862-3a5e2ab60d99?auto=format&fit=crop&w=800&q=80",
      variants: [
        {
          optionName: "Size",
          optionValue: "M",
          sku: "UW-POLO-M",
          pricePkr: 1999,
          stockQuantity: 15,
          isDefault: true,
        },
        {
          optionName: "Size",
          optionValue: "L",
          sku: "UW-POLO-L",
          pricePkr: 1999,
          stockQuantity: 8,
          isDefault: false,
        },
        {
          optionName: "Size",
          optionValue: "XL",
          sku: "UW-POLO-XL",
          pricePkr: 2099,
          stockQuantity: 0,
          isDefault: false,
        },
      ],
    });
  }

  if (kurtaCat) {
    // Storefront-Only product (proves aiEnabled=false NEVER appears in MCP search!)
    await ensureProductSeed({
      storeId: urbanwear.id,
      masterCategoryId: kurtaCat,
      title: "Festive Wash & Wear Kurta (Storefront Exclusive)",
      slug: "festive-wash-wear-kurta",
      description:
        "Exclusive storefront-only cotton blend kurta tailored in Lahore. Not listed on AI plugin.",
      searchTags: ["kurta", "shalwar kameez", "eid", "kapray"],
      basePricePkr: 3800,
      compareAtPricePkr: null,
      status: ProductStatus.PUBLISHED,
      aiEnabled: false,
      ratingAvg: 4.5,
      reviewCount: 4,
      imageUrl:
        "https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=800&q=80",
      variants: [
        {
          optionName: "Size",
          optionValue: "M",
          sku: "UW-KURTA-M",
          pricePkr: 3800,
          stockQuantity: 6,
          isDefault: true,
        },
      ],
    });
  }

  if (earbudsCat) {
    await ensureProductSeed({
      storeId: karachitech.id,
      masterCategoryId: earbudsCat,
      title: "SoundPulse Pro ANC Wireless Earbuds",
      slug: "soundpulse-pro-anc-earbuds",
      description:
        "Active Noise Cancelling wireless earbuds with 30-hour battery life and Type-C fast charging.",
      searchTags: ["earbuds", "bluetooth", "handsfree", "anc", "karachi"],
      basePricePkr: 5499,
      compareAtPricePkr: 4699,
      status: ProductStatus.PUBLISHED,
      aiEnabled: true,
      ratingAvg: 4.7,
      reviewCount: 19,
      imageUrl:
        "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=800&q=80",
      variants: [
        {
          optionName: "Color",
          optionValue: "Matte Black",
          sku: "KT-ANC-BLK",
          pricePkr: 4699,
          stockQuantity: 20,
          isDefault: true,
        },
        {
          optionName: "Color",
          optionValue: "Pearl White",
          sku: "KT-ANC-WHT",
          pricePkr: 4699,
          stockQuantity: 10,
          isDefault: false,
        },
      ],
    });
  }

  console.log(
    `Seed complete: ${categoryBySlug.size} Master Categories + 3 demo stores (urbanwear, karachitech, pausedshop).`
  );
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
