import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { env } from "../src/config/env.js";
import { BCRYPT_ROUNDS } from "../src/constants/auth.js";
import { Address } from "../src/modules/address/address.model.js";
import { Category } from "../src/modules/category/category.model.js";
import { Order } from "../src/modules/order/order.model.js";
import { Payment } from "../src/modules/payment/payment.model.js";
import { Product } from "../src/modules/product/product.model.js";
import { Shop } from "../src/modules/shop/shop.model.js";
import { User } from "../src/modules/user/user.model.js";

const demoPassword = "QuickBasket@2026";
const demoPrefix = "QB-DEMO";

const openingHours = [
  "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
].map((day) => ({ day, openTime: "07:00", closeTime: "22:00", isClosed: false }));

const users = [
  ["Arafat Rahman", "admin.demo@example.com", "admin"],
  ["Tanvir Hossain", "tanvir.manager@example.com", "manager"],
  ["Farzana Akter", "farzana.manager@example.com", "manager"],
  ["Mehedi Hasan", "mehedi.manager@example.com", "manager"],
  ["Sadika Rahman", "sadika.manager@example.com", "manager"],
  ["Rafiq Hossain", "rafiq.manager@example.com", "manager"],
  ["Rahim Uddin", "rahim.customer@example.com", "customer"],
  ["Karim Ahmed", "karim.customer@example.com", "customer"],
  ["Nusrat Jahan", "nusrat.customer@example.com", "customer"],
  ["Sumaiya Akter", "sumaiya.customer@example.com", "customer"],
  ["Fatema Khatun", "fatema.customer@example.com", "customer"],
  ["Arif Hossain", "arif.customer@example.com", "customer"],
  ["Sadia Islam", "sadia.customer@example.com", "customer"],
  ["Imran Ahmed", "imran.customer@example.com", "customer"],
  ["Shamima Khatun", "shamima.customer@example.com", "customer"],
  ["Nayeem Ahmed", "nayeem.customer@example.com", "customer"],
  ["Tasnim Islam", "tasnim.customer@example.com", "customer"],
  ["Rafiul Karim", "rafiul.customer@example.com", "customer"],
] as const;

const categories = [
  ["Vegetables", "vegetables", "Fresh vegetables and local greens"],
  ["Fruits", "fruits", "Seasonal Bangladeshi fruits"],
  ["Fish and Meat", "fish-and-meat", "Fresh fish, meat and eggs"],
  ["Rice and Grocery", "rice-and-grocery", "Rice, lentils and daily groceries"],
  ["Dairy and Snacks", "dairy-and-snacks", "Milk, dairy and everyday snacks"],
] as const;

const shops = [
  ["Puranpara Daily Bazar", "tanvir.manager@example.com", "Puranpara, Narsingdi Sadar", "Puranpara", 23.9222, 90.7102, 8, 150],
  ["Narsingdi Fresh Mart", "farzana.manager@example.com", "Thanar Road, Narsingdi", "Narsingdi Sadar", 23.9322, 90.7152, 9, 180],
  ["Shuvo General Store", "mehedi.manager@example.com", "Shilmandi, Narsingdi", "Shilmandi", 23.9410, 90.7030, 10, 160],
  ["Maa Grocery Corner", "sadika.manager@example.com", "College Road, Narsingdi", "College Road", 23.9280, 90.7200, 8, 200],
  ["Bismillah Super Shop", "rafiq.manager@example.com", "Station Road, Narsingdi", "Station Road", 23.9365, 90.7245, 11, 220],
  ["Al-Amin Daily Needs", "tanvir.manager@example.com", "Chinishpur, Narsingdi", "Chinishpur", 23.9175, 90.6995, 12, 170],
  ["Green Village Store", "farzana.manager@example.com", "Madhabdi, Narsingdi", "Madhabdi", 23.8865, 90.6775, 10, 160],
  ["Narsingdi Vegetable House", "mehedi.manager@example.com", "Mehmedpur, Narsingdi", "Mehmedpur", 23.9010, 90.6910, 9, 140],
  ["Rahman Brothers Grocery", "sadika.manager@example.com", "Velanagar, Narsingdi", "Velanagar", 23.9110, 90.7350, 11, 190],
  ["Fresh Basket Narsingdi", "rafiq.manager@example.com", "Court Road, Narsingdi", "Court Road", 23.9265, 90.7285, 8, 200],
] as const;

const shopImages = [
  "https://images.unsplash.com/photo-1542838132-92c53300491e",
  "https://images.unsplash.com/photo-1578916171728-46686eac8d58",
  "https://images.unsplash.com/photo-1604719312566-8912e9227c6a",
  "https://images.unsplash.com/photo-1534723452862-4c874018d66d",
  "https://images.unsplash.com/photo-1583258292688-d0213dc5a3a8",
  "https://images.unsplash.com/photo-1543168256-418811576931",
  "https://images.unsplash.com/photo-1555529771-35a38d2ddaf2",
  "https://images.unsplash.com/photo-1506617420156-8e4536971650",
  "https://images.unsplash.com/photo-1526481280695-3c687fd643ed",
  "https://images.unsplash.com/photo-1556742049-0cfed4f6a45d",
];

const productSeeds = [
  ["Potato", "আলু", "vegetables", 45, "kg", 42],
  ["Onion", "পেঁয়াজ", "vegetables", 85, "kg", 78],
  ["Tomato", "টমেটো", "vegetables", 95, "kg", 88],
  ["Green Chili", "কাঁচা মরিচ", "vegetables", 55, "100 g", 48],
  ["Brinjal", "বেগুন", "vegetables", 65, "kg", 58],
  ["Cucumber", "শসা", "vegetables", 60, "kg", 52],
  ["Carrot", "গাজর", "vegetables", 90, "kg", 82],
  ["Cauliflower", "ফুলকপি", "vegetables", 55, "piece", 48],
  ["Cabbage", "বাঁধাকপি", "vegetables", 50, "piece", 45],
  ["Spinach", "পালং শাক", "vegetables", 35, "bunch", 30],
  ["Red Amaranth", "লাল শাক", "vegetables", 32, "bunch", 28],
  ["Bottle Gourd", "লাউ", "vegetables", 70, "piece", 62],
  ["Banana", "কলা", "fruits", 80, "12 pcs", 72],
  ["Apple", "আপেল", "fruits", 260, "kg", 245],
  ["Orange", "কমলা", "fruits", 230, "kg", 215],
  ["Papaya", "পেঁপে", "fruits", 75, "piece", 68],
  ["Guava", "পেয়ারা", "fruits", 100, "kg", 90],
  ["Mango", "আম", "fruits", 150, "kg", 140],
  ["Watermelon", "তরমুজ", "fruits", 320, "piece", 290],
  ["Dragon Fruit", "ড্রাগন ফল", "fruits", 220, "piece", 195],
  ["Rui Fish", "রুই মাছ", "fish-and-meat", 320, "kg", 300],
  ["Katla Fish", "কাতলা মাছ", "fish-and-meat", 340, "kg", 325],
  ["Tilapia", "তেলাপিয়া", "fish-and-meat", 220, "kg", 205],
  ["Pangas", "পাঙ্গাস", "fish-and-meat", 180, "kg", 165],
  ["Hilsa Fish", "ইলিশ", "fish-and-meat", 1400, "kg", 1300],
  ["Chicken", "মুরগি", "fish-and-meat", 260, "kg", 245],
  ["Beef", "গরুর মাংস", "fish-and-meat", 760, "kg", 720],
  ["Mutton", "খাসির মাংস", "fish-and-meat", 1050, "kg", 990],
  ["Eggs", "ডিম", "fish-and-meat", 150, "12 pcs", 145],
  ["Miniket Rice", "মিনিকেট চাল", "rice-and-grocery", 420, "5 kg", 395],
  ["Nazirshail Rice", "নাজিরশাইল চাল", "rice-and-grocery", 480, "5 kg", 450],
  ["Chinigura Rice", "চিনিগুঁড়া চাল", "rice-and-grocery", 150, "kg", 140],
  ["Masoor Lentils", "মসুর ডাল", "rice-and-grocery", 155, "kg", 145],
  ["Moong Lentils", "মুগ ডাল", "rice-and-grocery", 180, "kg", 170],
  ["Chickpeas", "ছোলা", "rice-and-grocery", 140, "kg", 130],
  ["Flour", "আটা", "rice-and-grocery", 68, "kg", 64],
  ["Sugar", "চিনি", "rice-and-grocery", 130, "kg", 125],
  ["Salt", "লবণ", "rice-and-grocery", 38, "1 kg", 35],
  ["Soybean Oil", "সয়াবিন তেল", "rice-and-grocery", 188, "1 litre", 175],
  ["Mustard Oil", "সরিষার তেল", "rice-and-grocery", 210, "1 litre", 195],
  ["Milk", "দুধ", "dairy-and-snacks", 95, "1 litre", 90],
  ["Yogurt", "দই", "dairy-and-snacks", 90, "500 g", 82],
  ["Butter", "মাখন", "dairy-and-snacks", 180, "200 g", 170],
  ["Cheese", "চিজ", "dairy-and-snacks", 240, "200 g", 225],
  ["Bread", "পাউরুটি", "dairy-and-snacks", 65, "packet", 60],
] as const;

const snackSeeds = [
  ["Cream Biscuits", "ক্রিম বিস্কুট", "dairy-and-snacks", 45, "packet", 40],
  ["Digestive Biscuits", "ডাইজেস্টিভ বিস্কুট", "dairy-and-snacks", 85, "packet", 78],
  ["Instant Noodles", "নুডলস", "dairy-and-snacks", 25, "packet", 22],
  ["Tea", "চা পাতা", "dairy-and-snacks", 180, "500 g", 165],
  ["Coffee", "কফি", "dairy-and-snacks", 320, "200 g", 295],
] as const;

const productImageUrls = [
  "https://images.unsplash.com/photo-1518977676601-b53f82aba655",
  "https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb",
  "https://images.unsplash.com/photo-1561136594-7f68413baa99",
  "https://images.unsplash.com/photo-1583119022894-919a68a3d0e3",
  "https://images.unsplash.com/photo-1603833665858-e61d17a86224",
  "https://images.unsplash.com/photo-1568702846914-96b305d2aaeb",
  "https://images.unsplash.com/photo-1553279768-865429fa0078",
  "https://images.unsplash.com/photo-1547514701-42782101795e",
  "https://images.unsplash.com/photo-1586201375761-83865001e31c",
  "https://images.unsplash.com/photo-1585996744268-3c7e2b2d8e16",
  "https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b",
  "https://images.unsplash.com/photo-1587248720445-0d0c9c5eecf2",
  "https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5",
  "https://images.unsplash.com/photo-1563636619-e9143da7973b",
  "https://images.unsplash.com/photo-1587486913049-53fc88980cfc",
  "https://images.unsplash.com/photo-1604503468506-a8da13d82791",
  "https://images.unsplash.com/photo-1544943910-4c1dc44aab44",
  "https://images.unsplash.com/photo-1601050690597-df0568f70950",
  "https://images.unsplash.com/photo-1498837167922-ddd27525d352",
  "https://images.unsplash.com/photo-1547592180-85f173990554",
];

async function run() {
  await mongoose.connect(env.MONGODB_URI);
  console.info("Connected to MongoDB");
  const passwordHash = await bcrypt.hash(demoPassword, BCRYPT_ROUNDS);
  const userMap = new Map<string, Awaited<ReturnType<typeof User.findOne>>>();

  for (const [name, email, role] of users) {
    let user = await User.findOne({ email });
    if (!user) {
      user = await User.create({
        name,
        email,
        passwordHash,
        authProvider: "local",
        role,
        accountStatus: "active",
      });
    }
    userMap.set(email, user);
  }

  const categoryMap = new Map<string, Awaited<ReturnType<typeof Category.findOne>>>();
  for (const [name, slug, description] of categories) {
    let category = await Category.findOne({ slug });
    if (!category) {
      category = await Category.create({ name, slug, description, isActive: true });
    }
    categoryMap.set(slug, category);
  }

  const shopRecords = [];
  for (let index = 0; index < shops.length; index += 1) {
    const [name, managerEmail, address, locality, latitude, longitude, preparation, minimumOrder] = shops[index];
    const manager = userMap.get(managerEmail);
    if (!manager) throw new Error(`Missing demo manager ${managerEmail}`);
    let shop = await Shop.findOne({ name });
    if (!shop) {
      shop = await Shop.create({
        name,
        manager: manager._id,
        description: `Fictional neighborhood grocery store serving ${locality}, Narsingdi.`,
        address,
        city: "Narsingdi",
        area: locality,
        locality,
        localityType: "city",
        location: { type: "Point", coordinates: [longitude, latitude] },
        openingHours,
        availability: index % 4 === 3 ? "closed" : "open",
        estimatedPreparationMinutes: preparation,
        minimumOrder,
        image: `${shopImages[index]}?auto=format&fit=crop&w=900&q=80`,
      });
    } else {
      shop.manager = manager._id;
      shop.availability = index % 4 === 3 ? "closed" : "open";
      await shop.save();
    }
    shopRecords.push(shop);
  }

  const allProducts = [...productSeeds, ...snackSeeds];
  let newProductCount = 0;
  for (let index = 0; index < allProducts.length; index += 1) {
    const [englishName, banglaName, categorySlug, regularPrice, unit, discountedPrice] = allProducts[index];
    for (let copy = 0; copy < 2; copy += 1) {
      const shop = shopRecords[(index + copy * 3) % shopRecords.length];
      const category = categoryMap.get(categorySlug);
      if (!category) throw new Error(`Missing category ${categorySlug}`);
      const name = copy === 0 ? englishName : `${englishName} Premium`;
      const existing = await Product.findOne({ name, shop: shop._id });
      if (existing) {
        existing.image = `${productImageUrls[index % productImageUrls.length]}?auto=format&fit=crop&w=700&q=80`;
        await existing.save();
        continue;
      }
      await Product.create({
        shop: shop._id,
        category: category._id,
        name,
        description: `${banglaName} — fresh Bangladeshi ${englishName.toLowerCase()} supplied for daily grocery needs.`,
        price: regularPrice,
        discountedPrice,
        unit,
        stockQuantity: 20 + ((index * 7 + copy * 11) % 80),
        image: `${productImageUrls[index % productImageUrls.length]}?auto=format&fit=crop&w=700&q=80`,
        isAvailable: true,
        salesCount: 10 + ((index * 13 + copy * 5) % 180),
      });
      newProductCount += 1;
    }
  }

  const customerUsers = users.filter((entry) => entry[2] === "customer");
  let newAddressCount = 0;
  let newOrderCount = 0;
  let newPaymentCount = 0;
  const statuses = ["delivered", "delivered", "pending", "confirmed", "processing", "ready_for_delivery", "out_for_delivery", "cancelled"] as const;

  for (let index = 0; index < customerUsers.length; index += 1) {
    const [, email] = customerUsers[index];
    const customer = userMap.get(email);
    if (!customer) continue;
    let address = await Address.findOne({ user: customer._id });
    if (!address) {
      address = await Address.create({
        user: customer._id,
        label: "Home",
        recipientName: customer.name,
        phone: `+88017${String(10000000 + index * 1379).slice(-8)}`,
        streetAddress: `House ${12 + index}, Road ${2 + (index % 6)}, Narsingdi`,
        locality: "Narsingdi Sadar",
        localityType: "city",
        city: "Narsingdi",
        area: "Sadar",
        postalCode: "1600",
        location: { type: "Point", coordinates: [90.7152 + index * 0.001, 23.9322 + index * 0.001] },
        isDefault: true,
      });
      newAddressCount += 1;
    }

    if (index >= 12) continue;
    for (let orderIndex = 0; orderIndex < 2; orderIndex += 1) {
      const globalIndex = index * 2 + orderIndex;
      const orderNumber = `${demoPrefix}-${String(globalIndex + 1).padStart(3, "0")}`;
      const existingOrder = await Order.findOne({ orderNumber });
      if (existingOrder) continue;

      const shop = shopRecords[(globalIndex + 1) % shopRecords.length];
      const shopProducts = await Product.find({ shop: shop._id }).limit(3);
      if (shopProducts.length === 0) continue;
      const items = shopProducts.map((product, itemIndex) => {
        const quantity = 1 + ((globalIndex + itemIndex) % 3);
        const unitPrice = product.discountedPrice ?? product.price;
        return {
          product: product._id,
          name: product.name,
          unit: product.unit,
          quantity,
          unitPrice,
          regularUnitPrice: product.price,
        };
      });
      const subtotal = items.reduce((sum, item) => sum + item.regularUnitPrice * item.quantity, 0);
      const discount = items.reduce((sum, item) => sum + (item.regularUnitPrice - item.unitPrice) * item.quantity, 0);
      const deliveryFee = 30 + (globalIndex % 3) * 5;
      const status = statuses[globalIndex % statuses.length];
      const order = await Order.create({
        orderNumber,
        idempotencyKey: `${demoPrefix}-${customer._id}-${globalIndex}`,
        customer: customer._id,
        shop: shop._id,
        address: address._id,
        contactNumber: address.phone,
        deliveryAddress: {
          recipientName: address.recipientName,
          phone: address.phone,
          streetAddress: address.streetAddress,
          locality: address.locality,
          localityType: address.localityType,
          city: address.city,
          area: address.area,
          postalCode: address.postalCode,
        },
        paymentMethod: globalIndex % 3 === 0 ? "card" : "cash_on_delivery",
        items,
        subtotal,
        discount,
        deliveryFee,
        total: subtotal - discount + deliveryFee,
        status,
        inventoryDeducted: status === "delivered",
        inventoryRestored: status === "cancelled",
      });
      newOrderCount += 1;

      const existingPayment = await Payment.findOne({ order: order._id });
      if (!existingPayment) {
        await Payment.create({
          order: order._id,
          customer: customer._id,
          shop: shop._id,
          amount: order.total,
          currency: "BDT",
          method: order.paymentMethod,
          status: status === "delivered" ? "paid" : status === "cancelled" ? "cancelled" : "pending",
          provider: "demo_seed",
          providerReference: `${demoPrefix}-PAYMENT-${globalIndex + 1}`,
        });
        newPaymentCount += 1;
      }
    }
  }

  const productCount = await Product.countDocuments();
  const shopCount = await Shop.countDocuments();
  const demoCustomerCount = await User.countDocuments({ role: "customer", email: /@example\.com$/ });
  console.info(
    `Demo seed complete: ${shopCount} shops, ${productCount} products, ${demoCustomerCount} demo customers, ${newAddressCount} new addresses, ${newOrderCount} new orders, ${newPaymentCount} new demo payments.`,
  );
  await mongoose.disconnect();
}

run().catch(async (error: unknown) => {
  await mongoose.disconnect().catch(() => undefined);
  console.error("Demo seed failed", error);
  process.exitCode = 1;
});
