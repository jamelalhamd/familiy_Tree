import { db, collection, addDoc, serverTimestamp, auth } from '../firebase';
import { Tribe, Clan, Branch, Family, Individual } from '../types';

export async function seedMockData() {
  if (!auth.currentUser) {
    alert('يرجى تسجيل الدخول أولاً كمسؤول');
    return;
  }

  const userId = auth.currentUser.uid;

  try {
    const addInd = async (data: Partial<Individual>) => {
      return await addDoc(collection(db, 'individuals'), {
        status: 'approved',
        submittedBy: userId,
        createdAt: serverTimestamp(),
        ...data
      });
    };

    // Tribes Loop (2)
    for (let t = 1; t <= 2; t++) {
      const tribe = await addDoc(collection(db, 'tribes'), {
        name: `قبيلة تجريبية ${t}`,
        number: `TEST00${t}`,
        status: 'approved',
        submittedBy: userId,
        createdAt: serverTimestamp(),
      });

      // Clans Loop (3)
      for (let c = 1; c <= 3; c++) {
        const clan = await addDoc(collection(db, 'clans'), {
          tribeId: tribe.id,
          name: `عشيرة ${c} - ق${t}`,
          status: 'approved',
          submittedBy: userId,
          createdAt: serverTimestamp(),
        });

        // Branches Loop (10)
        for (let b = 1; b <= 10; b++) {
          const branch = await addDoc(collection(db, 'branches'), {
            clanId: clan.id,
            name: `فخذ ${b} - ع${c}`,
            status: 'approved',
            submittedBy: userId,
            createdAt: serverTimestamp(),
          });

          // Families Loop (4)
          for (let f = 1; f <= 4; f++) {
            const family = await addDoc(collection(db, 'families'), {
              branchId: branch.id,
              name: `عائلة ${f} - ف${b}`,
              status: 'approved',
              submittedBy: userId,
              createdAt: serverTimestamp(),
            });

            // Individuals (Heads) (2 per family for testing, scaled down from 5 to avoid browser timeout)
            for (let i = 1; i <= 2; i++) {
              const head = await addInd({
                fullName: `الجد ${i} (عائلة ${f})`,
                gender: 'male',
                tribeId: tribe.id,
                clanId: clan.id,
                branchId: branch.id,
                familyId: family.id,
              });

              // Children (3 per head)
              for (let ch = 1; ch <= 3; ch++) {
                const child = await addInd({
                  fullName: `الأبن ${ch} بن الجد ${i}`,
                  gender: 'male',
                  fatherId: head.id,
                  tribeId: tribe.id,
                  clanId: clan.id,
                  branchId: branch.id,
                  familyId: family.id,
                });

                // Grandchildren (2 per child)
                for (let gc = 1; gc <= 2; gc++) {
                  await addInd({
                    fullName: `الحفيد ${gc} بن ${ch}`,
                    gender: gc === 2 ? 'female' : 'male',
                    fatherId: child.id,
                    tribeId: tribe.id,
                    clanId: clan.id,
                    branchId: branch.id,
                    familyId: family.id,
                  });
                }
              }
            }
          }
        }
      }
    }

    return true; // Success
  } catch (error) {
    console.error('Error seeding data:', error);
    throw error;
  }
}
