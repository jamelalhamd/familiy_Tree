import { db, collection, addDoc, serverTimestamp, getDocs } from '../firebase';
import { Individual, FamilyTreeModel } from '../types';

const MALE_NAMES = ['محمد', 'أحمد', 'علي', 'عمر', 'يوسف', 'إبراهيم', 'خالد', 'حسن', 'حسين', 'محمود', 'عبدالله', 'عبدالرحمن', 'سعد', 'فهد', 'سلطان'];
const FEMALE_NAMES = ['فاطمة', 'مريم', 'عائشة', 'زينب', 'سارة', 'ليلى', 'نور', 'هدى', 'ريم', 'مى', 'نورة', 'جواهر', 'هيا', 'لطيفة', 'العنود'];
const FAMILY_NAMES = ['الهاشمي', 'القحطاني', 'العتيبي', 'المطيري', 'الدوسري', 'الشمري', 'العنزي', 'الحربي', 'الغامدي', 'الزهراني'];
const LOCATIONS = ['الرياض', 'جدة', 'مكة المكرمة', 'المدينة المنورة', 'الدمام', 'الطائف', 'تبوك', 'بريدة', 'خميس مشيط', 'الهفوف'];
const PROFESSIONS = ['مهندس', 'طبيب', 'معلم', 'محامي', 'محاسب', 'طيار', 'مبرمج', 'كاتب', 'فنان', 'رجل أعمال'];
const EDUCATION_LEVELS: Individual['educationLevel'][] = ['جامعي', 'معهد', 'ثانوي', 'إعدادي', 'ابتدائي', 'أمي'];

export async function seedFamilyData(countPerTree: number = 50) {
  try {
    const tribesSnapshot = await getDocs(collection(db, 'tribes'));
    const tribes = tribesSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as any));

    if (tribes.length === 0) {
      console.error('No tribes found to seed data into.');
      return;
    }

    for (const tribe of tribes) {
      console.log(`Seeding ${countPerTree} members for tribe: ${tribe.name}`);
      
      for (let i = 0; i < countPerTree; i++) {
        const gender = Math.random() > 0.5 ? 'male' : 'female';
        const firstName = gender === 'male' 
          ? MALE_NAMES[Math.floor(Math.random() * MALE_NAMES.length)]
          : FEMALE_NAMES[Math.floor(Math.random() * FEMALE_NAMES.length)];
        const familyName = FAMILY_NAMES[Math.floor(Math.random() * FAMILY_NAMES.length)];
        
        const individual: Omit<Individual, 'id'> = {
          fullName: `${firstName} ${MALE_NAMES[Math.floor(Math.random() * MALE_NAMES.length)]} ${familyName}`,
          gender: gender as 'male' | 'female',
          dateOfBirth: `${1950 + Math.floor(Math.random() * 60)}-${String(1 + Math.floor(Math.random() * 12)).padStart(2, '0')}-${String(1 + Math.floor(Math.random() * 28)).padStart(2, '0')}`,
          placeOfBirth: LOCATIONS[Math.floor(Math.random() * LOCATIONS.length)],
          residence: LOCATIONS[Math.floor(Math.random() * LOCATIONS.length)],
          profession: PROFESSIONS[Math.floor(Math.random() * PROFESSIONS.length)],
          educationLevel: EDUCATION_LEVELS[Math.floor(Math.random() * EDUCATION_LEVELS.length)],
          tribeId: tribe.id!,
          clanId: '',
          branchId: '',
          familyId: '',
          status: 'approved',
          submittedBy: 'system_seed',
          createdAt: serverTimestamp(),
          notes: 'بيانات تجريبية تم إنشاؤها آلياً للفحص والاختبار.'
        };

        await addDoc(collection(db, 'individuals'), individual);
      }
    }
    
    console.log('Seeding completed successfully!');
    return true;
  } catch (error) {
    console.error('Error seeding data:', error);
    throw error;
  }
}
