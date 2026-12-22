import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { env } from "../src/config/env.js";
import { BCRYPT_ROUNDS } from "../src/constants/auth.js";
import { Category } from "../src/modules/category/category.model.js";
import { Product } from "../src/modules/product/product.model.js";
import { Shop } from "../src/modules/shop/shop.model.js";
import { User } from "../src/modules/user/user.model.js";

const demoPassword = "QuickBasket@2026";

const users = [
  { name: "Arafat Rahman", email: "admin.demo@example.com", role: "admin" as const },
  { name: "Tanvir Hossain", email: "tanvir.manager@example.com", role: "manager" as const },
  { name: "Farzana Akter", email: "farzana.manager@example.com", role: "manager" as const },
  { name: "Mehedi Hasan", email: "mehedi.manager@example.com", role: "manager" as const },
  { name: "Shamima Khatun", email: "shamima.customer@example.com", role: "customer" as const },
  { name: "Nayeem Ahmed", email: "nayeem.customer@example.com", role: "customer" as const },
  { name: "Tasnim Islam", email: "tasnim.customer@example.com", role: "customer" as const },
  { name: "Rafiul Karim", email: "rafiul.customer@example.com", role: "customer" as const },
  { name: "Nabila Chowdhury", email: "nabila.customer@example.com", role: "customer" as const },
  { name: "Sajid Mahmud", email: "sajid.customer@example.com", role: "customer" as const },
];

const categories = [
  ["Vegetables", "vegetables", "Fresh vegetables and local greens"],
  ["Fruits", "fruits", "Seasonal fruits"],
  ["Rice and Grains", "rice-and-grains", "Rice, flour and grains"],
  ["Meat and Fish", "meat-and-fish", "Fresh meat and fish"],
  ["Dairy and Eggs", "dairy-and-eggs", "Milk, eggs and dairy"],
  ["Cooking Essentials", "cooking-essentials", "Oil, salt, sugar and spices"],
];

const openingHours = [
  "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
].map((day) => ({
  day,
  openTime: "07:00",
  closeTime: "22:00",
  isClosed: false,
}));

async function run() {
  await mongoose.connect(env.MONGODB_URI);
  console.info("Connected to MongoDB");

  const passwordHash = await bcrypt.hash(demoPassword, BCRYPT_ROUNDS);
  const demoUsers = new Map<string, Awaited<ReturnType<typeof User.findOne>>>();

  for (const account of users) {
    const existing = await User.findOne({ email: account.email });
    if (existing) {
      demoUsers.set(account.email, existing);
      continue;
    }
    const created = await User.create({
      name: account.name,
      email: account.email,
      passwordHash,
      authProvider: "local",
      role: account.role,
      accountStatus: "active",
    });
    demoUsers.set(account.email, created);
  }

  const categoryRecords = new Map<string, Awaited<ReturnType<typeof Category.findOne>>>();
  for (const [name, slug, description] of categories) {
    let category = await Category.findOne({ slug });
    if (!category) {
      category = await Category.create({
        name,
        slug,
        description,
        isActive: true,
      });
    }
    categoryRecords.set(slug, category);
  }

  const shopInputs = [
    {
      name: "Narsingdi Bazar",
      managerEmail: "tanvir.manager@example.com",
      description: "Fresh groceries and daily essentials from Narsingdi Sadar.",
      address: "Main Road, Narsingdi Sadar",
      city: "Narsingdi",
      area: "Sadar",
      locality: "Narsingdi Sadar",
      localityType: "city" as const,
      coordinates: [90.7152, 23.9322] as [number, number],
      preparation: 8,
      minimumOrder: 150,
      image: "https://images.unsplash.com/photo-1542838132-92c53300491e",
    },
    {
      name: "Mayer Doa Store",
      managerEmail: "farzana.manager@example.com",
      description: "A trusted family grocery store in Dhanmondi.",
      address: "Road 8, Dhanmondi",
      city: "Dhaka",
      area: "Dhanmondi",
      locality: "Dhanmondi",
      localityType: "city" as const,
      coordinates: [90.3751, 23.7465] as [number, number],
      preparation: 10,
      minimumOrder: 200,
      image: "https://images.unsplash.com/photo-1578916171728-46686eac8d58",
    },
    {
      name: "Bhai Bhai General Store",
      managerEmail: "mehedi.manager@example.com",
      description: "Daily groceries for households in Tongi and Gazipur.",
      address: "Station Road, Tongi",
      city: "Gazipur",
      area: "Tongi",
      locality: "Tongi",
      localityType: "town" as const,
      coordinates: [90.4085, 23.8998] as [number, number],
      preparation: 12,
      minimumOrder: 180,
      image: "https://images.unsplash.com/photo-1604719312566-8912e9227c6a",
    },
  ];

  const shops = [];
  for (const shopInput of shopInputs) {
    const manager = demoUsers.get(shopInput.managerEmail);
    if (!manager) throw new Error(`Missing demo manager: ${shopInput.managerEmail}`);

    let shop = await Shop.findOne({ name: shopInput.name });
    if (!shop) {
      shop = await Shop.create({
        name: shopInput.name,
        manager: manager._id,
        description: shopInput.description,
        address: shopInput.address,
        city: shopInput.city,
        area: shopInput.area,
        locality: shopInput.locality,
        localityType: shopInput.localityType,
        location: { type: "Point", coordinates: shopInput.coordinates },
        openingHours,
        availability: "open",
        estimatedPreparationMinutes: shopInput.preparation,
        minimumOrder: shopInput.minimumOrder,
        image: shopInput.image,
      });
    } else {
      shop.manager = manager._id;
      shop.availability = "open";
      await shop.save();
    }
    shops.push(shop);
  }

  const productSeeds = [
    ["Potato", "Fresh locally sourced potato", "vegetables", "kg", 45, 42, 80],
    ["Onion", "Fresh dry red onion", "vegetables", "kg", 75, 70, 100],
    ["Tomato", "Ripe cooking tomato", "vegetables", "kg", 90, 85, 70],
    ["Cucumber", "Crunchy green cucumber", "vegetables", "kg", 55, 50, 60],
    ["Green chilli", "Fresh green chilli", "vegetables", "100 g", 30, 25, 60],
    ["Banana", "Fresh ripe bananas", "fruits", "12 pcs", 80, 75, 60],
    ["Apple", "Fresh imported apple", "fruits", "kg", 260, 245, 40],
    ["Mango", "Seasonal Himsagar mango", "fruits", "kg", 140, 130, 50],
    ["Orange", "Juicy fresh orange", "fruits", "kg", 230, 220, 35],
    ["Miniket Rice", "Premium polished miniket rice", "rice-and-grains", "5 kg", 420, 395, 35],
    ["Red Lentils", "Clean red lentils (masoor dal)", "rice-and-grains", "kg", 155, 145, 50],
    ["Ata Flour", "Fresh atta flour", "rice-and-grains", "kg", 68, 65, 45],
    ["Sugar", "White granulated sugar", "cooking-essentials", "kg", 130, 125, 50],
    ["Iodized Salt", "Fine iodized salt", "cooking-essentials", "1 kg", 38, 35, 80],
    ["Mustard Oil", "Pure locally bottled mustard oil", "cooking-essentials", "1 litre", 210, 195, 45],
    ["Fresh Milk", "Pasteurized cow milk", "dairy-and-eggs", "1 litre", 95, 90, 40],
    ["Eggs", "Farm fresh eggs", "dairy-and-eggs", "12 pcs", 150, 145, 60],
    ["Butter", "Salted dairy butter", "dairy-and-eggs", "200 g", 180, 170, 30],
    ["Broiler Chicken", "Fresh cleaned broiler chicken", "meat-and-fish", "kg", 260, 245, 35],
    ["Hilsa Fish", "Fresh Hilsa fish", "meat-and-fish", "kg", 1400, 1300, 12],
  ] as const;

  const imageUrls = [
    "https://images.unsplash.com/photo-1518977676601-b53f82aba655",
    "https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb",
    "https://images.unsplash.com/photo-1561136594-7f68413baa99",
    "https://images.unsplash.com/photo-1604977042946-1a9e2ef9d5a1",
    "https://images.unsplash.com/photo-1583119022894-919a68a3d0e3",
    "https://images.unsplash.com/photo-1603833665858-e61d17a86224",
    "https://images.unsplash.com/photo-1568702846914-96b305d2aaeb",
    "https://images.unsplash.com/photo-1553279768-865429fa0078",
    "https://images.unsplash.com/photo-1547514701-42782101795e",
    "https://images.unsplash.com/photo-1586201375761-83865001e31c",
    "https://images.unsplash.com/photo-1585996744268-3c7e2b2d8e16",
    "https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b",
    "https://images.unsplash.com/photo-1587248720445-0d0c9c5eecf2",
    "https://images.unsplash.com/photo-1523906630132-3c8b6d1f3b7a",
    "https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5",
    "https://images.unsplash.com/photo-1550583724-b2692b85b5fe",
    "https://images.unsplash.com/photo-1587486913049-53fc88980cfc",
    "https://images.unsplash.com/photo-1589985270826-4b7bb135bc9d",
    "https://images.unsplash.com/photo-1604503468506-a8da13d82791",
    "https://images.unsplash.com/photo-1544943910-4c1dc44aab44",
  ];

  let seededCount = 0;
  for (let index = 0; index < productSeeds.length; index += 1) {
    const [name, description, categorySlug, unit, price, discountedPrice, stock] = productSeeds[index];
    const shop = shops[index % shops.length];
    const category = categoryRecords.get(categorySlug);
    if (!category) throw new Error(`Missing category: ${categorySlug}`);

    const existing = await Product.findOne({ name, shop: shop._id });
    if (existing) continue;
    await Product.create({
      shop: shop._id,
      category: category._id,
      name,
      description,
      price,
      discountedPrice,
      unit,
      stockQuantity: stock,
      image: imageUrls[index],
      isAvailable: true,
      salesCount: 0,
    });
    seededCount += 1;
  }

  console.info(`Seed complete: ${users.length} demo users, ${shops.length} shops, ${categories.length} categories, ${seededCount} new products.`);
  await mongoose.disconnect();
}

run().catch(async (error: unknown) => {
  await mongoose.disconnect().catch(() => undefined);
  console.error("Demo seed failed", error);
  process.exitCode = 1;
});
