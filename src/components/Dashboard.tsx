import React, { useState, useEffect } from 'react';
import { collection, onSnapshot, db, query, where, auth, handleFirestoreError, OperationType } from '../firebase';
import { Tribe, Clan, Branch, Family, Individual } from '../types';
import { Users, Landmark, Users as UsersIcon, GitBranch, Home, GraduationCap, Briefcase, PieChart as PieChartIcon, BarChart as BarChartIcon, Download, Printer, Database } from 'lucide-react';
import { seedMockData } from './SeedData';
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend } from 'recharts';
import { motion } from 'motion/react';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

export default function Dashboard() {
  const [stats, setStats] = useState({
    tribes: 0,
    clans: 0,
    branches: 0,
    families: 0,
    individuals: 0,
    males: 0,
    females: 0,
    doctors: 0,
    medicalStudents: 0,
    engineers: 0,
    engineeringStudents: 0,
    universityGraduates: 0,
    universityStudents: 0,
    instituteGraduates: 0,
    instituteStudents: 0,
    highSchool: 0,
    preparatory: 0,
    primary: 0,
    illiterate: 0,
  });

  const [tribes, setTribes] = useState<Tribe[]>([]);
  const [clans, setClans] = useState<Clan[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [families, setFamilies] = useState<Family[]>([]);
  const [individuals, setIndividuals] = useState<Individual[]>([]);

  const [selectedTribeId, setSelectedTribeId] = useState('');
  const [selectedClanId, setSelectedClanId] = useState('');
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [selectedFamilyId, setSelectedFamilyId] = useState('');
  const [selectedIndividualId, setSelectedIndividualId] = useState('');
  const [selectedDesignation, setSelectedDesignation] = useState<string>('');

  const [reportTribeId, setReportTribeId] = useState('');
  const [reportClanId, setReportClanId] = useState('');
  const [reportBranchId, setReportBranchId] = useState('');
  const [reportFamilyId, setReportFamilyId] = useState('');
  const [reportIndividualId, setReportIndividualId] = useState('');

  const [viewMode, setViewMode] = useState<'overview' | 'detailed'>('overview');
  const [reportLevel, setReportLevel] = useState<'tribe' | 'clan' | 'branch' | 'family' | 'individual'>('tribe');

  const [educationData, setEducationData] = useState<any[]>([]);
  const [professionData, setProfessionData] = useState<any[]>([]);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    if (!auth.currentUser) return;

    const unsubTribes = onSnapshot(query(collection(db, 'tribes'), where('status', '==', 'approved')), (s) => {
      setTribes(s.docs.map(d => ({ id: d.id, ...d.data() } as Tribe)));
      setStats(prev => ({ ...prev, tribes: s.size }));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'tribes');
    });
    const unsubClans = onSnapshot(query(collection(db, 'clans'), where('status', '==', 'approved')), (s) => {
      setClans(s.docs.map(d => ({ id: d.id, ...d.data() } as Clan)));
      setStats(prev => ({ ...prev, clans: s.size }));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'clans');
    });
    const unsubBranches = onSnapshot(query(collection(db, 'branches'), where('status', '==', 'approved')), (s) => {
      setBranches(s.docs.map(d => ({ id: d.id, ...d.data() } as Branch)));
      setStats(prev => ({ ...prev, branches: s.size }));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'branches');
    });
    const unsubFamilies = onSnapshot(query(collection(db, 'families'), where('status', '==', 'approved')), (s) => {
      setFamilies(s.docs.map(d => ({ id: d.id, ...d.data() } as Family)));
      setStats(prev => ({ ...prev, families: s.size }));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'families');
    });
    
    const unsubInd = onSnapshot(query(collection(db, 'individuals'), where('status', '==', 'approved')), (s) => {
      const allInds = s.docs.map(d => ({ id: d.id, ...d.data() } as Individual));
      setIndividuals(allInds);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'individuals');
    });

    return () => {
      unsubTribes(); unsubClans(); unsubBranches(); unsubFamilies(); unsubInd();
    };
  }, [auth.currentUser]);

  useEffect(() => {
    let filtered = individuals;
    if (selectedTribeId) filtered = filtered.filter(i => i.tribeId === selectedTribeId);
    if (selectedClanId) filtered = filtered.filter(i => i.clanId === selectedClanId);
    if (selectedBranchId) filtered = filtered.filter(i => i.branchId === selectedBranchId);
    if (selectedFamilyId) filtered = filtered.filter(i => i.familyId === selectedFamilyId);
    if (selectedIndividualId) filtered = filtered.filter(i => i.id === selectedIndividualId);
    if (selectedDesignation) filtered = filtered.filter(i => i.designation === selectedDesignation);

    const males = filtered.filter(d => d.gender === 'male').length;
    const females = filtered.filter(d => d.gender === 'female').length;
    
    // Detailed stats
    const detailedStats = {
      doctors: 0,
      medicalStudents: 0,
      engineers: 0,
      engineeringStudents: 0,
      universityGraduates: 0,
      universityStudents: 0,
      instituteGraduates: 0,
      instituteStudents: 0,
      highSchool: 0,
      preparatory: 0,
      primary: 0,
      illiterate: 0,
    };

    filtered.forEach(ind => {
      const prof = (ind.profession || ind.notes || '').toLowerCase();
      const edu = ind.educationLevel;

      // Doctors & Medical Students
      if (prof.includes('طبيب') || prof.includes('دكتور') || prof.includes('doctor')) {
        if (prof.includes('طالب') || prof.includes('student')) detailedStats.medicalStudents++;
        else detailedStats.doctors++;
      }
      // Engineers & Engineering Students
      else if (prof.includes('مهندس') || prof.includes('engineer')) {
        if (prof.includes('طالب') || prof.includes('student')) detailedStats.engineeringStudents++;
        else detailedStats.engineers++;
      }

      // Education Levels
      if (edu === 'طبيب') detailedStats.doctors++;
      else if (edu === 'مهندس') detailedStats.engineers++;
      else if (edu === 'جامعي') detailedStats.universityGraduates++;
      else if (edu === 'معهد') detailedStats.instituteGraduates++;
      else if (edu === 'ثانوي') detailedStats.highSchool++;
      else if (edu === 'إعدادي') detailedStats.preparatory++;
      else if (edu === 'ابتدائي') detailedStats.primary++;
      else if (edu === 'أمي') detailedStats.illiterate++;

      // Check for students in notes/profession if not explicitly in educationLevel
      if (prof.includes('طالب جامعة') || prof.includes('university student')) detailedStats.universityStudents++;
      if (prof.includes('طالب معهد') || prof.includes('institute student')) detailedStats.instituteStudents++;
    });

    setStats(prev => ({ 
      ...prev, 
      individuals: filtered.length, 
      males, 
      females,
      ...detailedStats 
    }));

    // Education stats
    const eduMap: Record<string, number> = {};
    filtered.forEach(d => {
      if (d.educationLevel) eduMap[d.educationLevel] = (eduMap[d.educationLevel] || 0) + 1;
    });
    setEducationData(Object.entries(eduMap).map(([name, value]) => ({ name, value })));

    // Profession stats
    const profMap: Record<string, number> = {};
    filtered.forEach(d => {
      if (d.profession) profMap[d.profession] = (profMap[d.profession] || 0) + 1;
    });
    setProfessionData(Object.entries(profMap).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 10));
  }, [individuals, selectedTribeId, selectedClanId, selectedBranchId, selectedFamilyId]);

  const currentReportEntityId = reportLevel === 'tribe' ? reportTribeId : 
                                reportLevel === 'clan' ? reportClanId : 
                                reportLevel === 'branch' ? reportBranchId : 
                                reportLevel === 'family' ? reportFamilyId : 
                                reportIndividualId;

  const exportStatsPDF = () => {
    if (individuals.length === 0) return;
    
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4'
    });

    const reportCanvas = document.createElement('canvas');
    reportCanvas.width = 1200;
    reportCanvas.height = 1600;
    const rCtx = reportCanvas.getContext('2d');
    
    if (rCtx) {
      rCtx.fillStyle = '#ffffff';
      rCtx.fillRect(0, 0, 1200, 1600);
      
      // Header
      rCtx.fillStyle = '#171717';
      rCtx.font = 'bold 40px Amiri, serif';
      rCtx.textAlign = 'center';
      rCtx.fillText('تقرير إحصائيات شجرة العائلة', 600, 100);
      
      let subTitle = 'إحصائيات عامة';
      if (selectedFamilyId) {
        const fam = families.find(f => f.id === selectedFamilyId);
        if (fam) subTitle = `عائلة: ${fam.name}`;
      } else if (selectedBranchId) {
        const br = branches.find(b => b.id === selectedBranchId);
        if (br) subTitle = `فخذ: ${br.name}`;
      } else if (selectedClanId) {
        const cl = clans.find(c => c.id === selectedClanId);
        if (cl) subTitle = `عشيرة: ${cl.name}`;
      } else if (selectedTribeId) {
        const tr = tribes.find(t => t.id === selectedTribeId);
        if (tr) subTitle = `قبيلة: ${tr.name}`;
      }
      
      rCtx.font = 'bold 30px Amiri, serif';
      rCtx.fillStyle = '#404040';
      rCtx.fillText(subTitle, 600, 160);
      
      rCtx.font = '20px Amiri, serif';
      rCtx.fillText(`تاريخ التقرير: ${new Date().toLocaleDateString('ar-SA')}`, 600, 200);
      
      // Stats Grid
      const statsList = [
        { label: 'إجمالي الأفراد', value: stats.individuals },
        { label: 'أطباء', value: stats.doctors },
        { label: 'طلاب طب', value: stats.medicalStudents },
        { label: 'مهندسين', value: stats.engineers },
        { label: 'طلاب هندسة', value: stats.engineeringStudents },
        { label: 'جامعيين', value: stats.universityGraduates },
        { label: 'طلاب جامعة', value: stats.universityStudents },
        { label: 'خريجي معاهد', value: stats.instituteGraduates },
        { label: 'طلاب معاهد', value: stats.instituteStudents },
        { label: 'ثانوي', value: stats.highSchool },
        { label: 'إعدادي', value: stats.preparatory },
        { label: 'ابتدائي', value: stats.primary },
        { label: 'أمي', value: stats.illiterate },
      ];
      
      rCtx.textAlign = 'right';
      let y = 300;
      statsList.forEach((item, i) => {
        rCtx.fillStyle = i % 2 === 0 ? '#f8fafc' : '#ffffff';
        rCtx.fillRect(100, y - 40, 1000, 60);
        
        rCtx.fillStyle = '#171717';
        rCtx.font = 'bold 24px Amiri, serif';
        rCtx.fillText(item.label, 1050, y);
        rCtx.fillText(item.value.toString(), 150, y);
        y += 70;
      });

      // Detailed Breakdown by Family (if multiple families are present)
      if (!selectedFamilyId) {
        y += 50;
        rCtx.textAlign = 'center';
        rCtx.fillStyle = '#171717';
        rCtx.font = 'bold 30px Amiri, serif';
        
        let sectionTitle = 'توزيع الإحصائيات حسب العائلات';
        if (selectedBranchId) sectionTitle += ` لـ فخذ: ${branches.find(b => b.id === selectedBranchId)?.name}`;
        else if (selectedClanId) sectionTitle += ` لـ عشيرة: ${clans.find(c => c.id === selectedClanId)?.name}`;
        else if (selectedTribeId) sectionTitle += ` لـ قبيلة: ${tribes.find(t => t.id === selectedTribeId)?.name}`;
        
        rCtx.fillText(sectionTitle, 600, y);
        y += 60;

        // Table Header
        rCtx.fillStyle = '#f8fafc';
        rCtx.fillRect(100, y - 30, 1000, 50);
        rCtx.fillStyle = '#475569';
        rCtx.font = 'bold 18px Amiri, serif';
        rCtx.textAlign = 'right';
        rCtx.fillText('اسم العائلة', 1050, y);
        rCtx.textAlign = 'center';
        rCtx.fillText('العدد', 800, y);
        rCtx.fillText('أطباء', 650, y);
        rCtx.fillText('مهندسين', 500, y);
        rCtx.fillText('جامعيين', 350, y);
        y += 50;
        
        const familiesInView = families.filter(f => {
          if (selectedBranchId) return f.branchId === selectedBranchId;
          if (selectedClanId) {
            const brs = branches.filter(b => b.clanId === selectedClanId).map(b => b.id);
            return brs.includes(f.branchId);
          }
          if (selectedTribeId) {
            const cls = clans.filter(c => c.tribeId === selectedTribeId).map(c => c.id);
            const brs = branches.filter(b => cls.includes(b.clanId)).map(b => b.id);
            return brs.includes(f.branchId);
          }
          return true;
        });

        familiesInView.forEach((fam, idx) => {
          if (y > 1450) return;
          
          const famInds = individuals.filter(i => i.familyId === fam.id);
          if (famInds.length === 0) return;
          
          const famDocs = famInds.filter(i => i.educationLevel === 'طبيب' || (i.profession || '').includes('طبيب')).length;
          const famEngs = famInds.filter(i => i.educationLevel === 'مهندس' || (i.profession || '').includes('مهندس')).length;
          const famUniv = famInds.filter(i => i.educationLevel === 'جامعي' || (i.profession || '').includes('جامعة')).length;
          
          if (idx % 2 === 0) {
            rCtx.fillStyle = '#f1f5f9';
            rCtx.fillRect(100, y - 30, 1000, 45);
          }
          
          rCtx.textAlign = 'right';
          rCtx.fillStyle = '#1e293b';
          rCtx.font = 'bold 18px Amiri, serif';
          rCtx.fillText(fam.name, 1050, y);
          
          rCtx.textAlign = 'center';
          rCtx.font = '16px Amiri, serif';
          rCtx.fillText(famInds.length.toString(), 800, y);
          rCtx.fillText(famDocs.toString(), 650, y);
          rCtx.fillText(famEngs.toString(), 500, y);
          rCtx.fillText(famUniv.toString(), 350, y);
          
          y += 45;
        });
      }

      // Footer
      rCtx.textAlign = 'center';
      rCtx.fillStyle = '#94a3b8';
      rCtx.font = 'italic 18px Amiri, serif';
      rCtx.fillText('تم إنشاء هذا التقرير بواسطة نظام إدارة شجرة العائلة التفاعلي', 600, 1550);

      const imgData = reportCanvas.toDataURL('image/png', 0.9);
      doc.addImage(imgData, 'PNG', 0, 0, 210, 280);
      doc.save(`family-stats-${new Date().getTime()}.pdf`);
    }
  };

  const exportDetailedPDF = async () => {
    if (!currentReportEntityId || isExporting) return;
    setIsExporting(true);

    try {
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      const reportCanvas = document.createElement('canvas');
      reportCanvas.width = 1200;
      // Calculate height based on number of entities
      let entitiesToDraw: { title: string; inds: Individual[] }[] = [];
      
      if (reportLevel === 'tribe') {
        entitiesToDraw = clans.filter(c => c.tribeId === currentReportEntityId).map(clan => ({
          title: `عشيرة: ${clan.name}`,
          inds: individuals.filter(i => i.clanId === clan.id)
        }));
      } else if (reportLevel === 'clan') {
        entitiesToDraw = branches.filter(b => b.clanId === currentReportEntityId).map(branch => ({
          title: `فخذ: ${branch.name}`,
          inds: individuals.filter(i => i.branchId === branch.id)
        }));
      } else if (reportLevel === 'branch') {
        entitiesToDraw = families.filter(f => f.branchId === currentReportEntityId).map(family => ({
          title: `عائلة: ${family.name}`,
          inds: individuals.filter(i => i.familyId === family.id)
        }));
      } else if (reportLevel === 'family') {
        const fam = families.find(f => f.id === currentReportEntityId);
        if (fam) {
          entitiesToDraw = [{
            title: `عائلة: ${fam.name}`,
            inds: individuals.filter(i => i.familyId === fam.id)
          }];
        }
      } else if (reportLevel === 'individual') {
        const ind = individuals.find(i => i.id === currentReportEntityId);
        if (ind) {
          entitiesToDraw = [{
            title: `فرد: ${ind.fullName}`,
            inds: [ind]
          }];
        }
      }

      // Each table takes about 800px height if fully drawn, but we'll use a dynamic height
      reportCanvas.height = Math.max(1600, 400 + entitiesToDraw.length * 900);
      const rCtx = reportCanvas.getContext('2d');
      
      if (rCtx) {
        rCtx.fillStyle = '#f5f5f5';
        rCtx.fillRect(0, 0, reportCanvas.width, reportCanvas.height);
        
        // Header
        rCtx.fillStyle = '#171717';
        rCtx.font = 'bold 44px Amiri, serif';
        rCtx.textAlign = 'center';
        rCtx.fillText('التقرير الإحصائي المفصل', 600, 100);
        
        const entityName = reportLevel === 'tribe' ? tribes.find(t => t.id === currentReportEntityId)?.name : 
                         reportLevel === 'clan' ? clans.find(c => c.id === currentReportEntityId)?.name : 
                         reportLevel === 'branch' ? branches.find(b => b.id === currentReportEntityId)?.name : 
                         reportLevel === 'family' ? families.find(f => f.id === currentReportEntityId)?.name :
                         individuals.find(i => i.id === currentReportEntityId)?.fullName;
        
        rCtx.font = 'bold 32px Amiri, serif';
        rCtx.fillText(`${reportLevel === 'tribe' ? 'القبيلة' : reportLevel === 'clan' ? 'العشيرة' : reportLevel === 'branch' ? 'الفخذ' : reportLevel === 'family' ? 'العائلة' : 'الفرد'}: ${entityName}`, 600, 160);
        rCtx.font = '22px Amiri, serif';
        rCtx.fillText(`تاريخ التقرير: ${new Date().toLocaleDateString('ar-SA')}`, 600, 210);

        let y = 300;
        entitiesToDraw.forEach((entity) => {
          // Draw Table Box
          rCtx.fillStyle = '#ffffff';
          rCtx.shadowColor = 'rgba(0,0,0,0.1)';
          rCtx.shadowBlur = 20;
          rCtx.fillRect(100, y, 1000, 850);
          rCtx.shadowBlur = 0;

          // Table Header
          rCtx.fillStyle = '#171717';
          rCtx.fillRect(100, y, 1000, 70);
          rCtx.fillStyle = '#ffffff';
          rCtx.font = 'bold 28px Amiri, serif';
          rCtx.textAlign = 'right';
          rCtx.fillText(`جدول تفصيلي لـ: ${entity.title}`, 1050, y + 45);

          // Calculate stats for this entity
          const tableStats = {
            doctors: 0, medicalStudents: 0, engineers: 0, engineeringStudents: 0,
            teachers: 0, lawyers: 0, employees: 0, business: 0, military: 0, craftsmen: 0,
            media: 0, tech: 0, artists: 0, retired: 0,
            universityGraduates: 0, universityStudents: 0, instituteGraduates: 0, instituteStudents: 0,
            highSchool: 0, preparatory: 0, primary: 0, illiterate: 0
          };

          entity.inds.forEach(ind => {
            const prof = (ind.profession || ind.notes || '').toLowerCase();
            const edu = ind.educationLevel;
            if (prof.includes('طبيب') || prof.includes('دكتور')) {
              if (prof.includes('طالب')) tableStats.medicalStudents++; else tableStats.doctors++;
            } else if (prof.includes('مهندس')) {
              if (prof.includes('طالب')) tableStats.engineeringStudents++; else tableStats.engineers++;
            }
            if (prof.includes('معلم') || prof.includes('مدرس')) tableStats.teachers++;
            if (prof.includes('محامي')) tableStats.lawyers++;
            if (prof.includes('موظف')) tableStats.employees++;
            if (prof.includes('تجارة') || prof.includes('أعمال حرة')) tableStats.business++;
            if (prof.includes('عسكري') || prof.includes('شرطة')) tableStats.military++;
            if (prof.includes('حرفي') || prof.includes('مهني')) tableStats.craftsmen++;
            if (prof.includes('إعلام') || prof.includes('صحافة')) tableStats.media++;
            if (prof.includes('برمجة') || prof.includes('تقنية')) tableStats.tech++;
            if (prof.includes('فنان') || prof.includes('رسم')) tableStats.artists++;
            if (prof.includes('متقاعد')) tableStats.retired++;
            if (edu === 'طبيب') tableStats.doctors++;
            else if (edu === 'مهندس') tableStats.engineers++;
            else if (edu === 'جامعي') tableStats.universityGraduates++;
            else if (edu === 'معهد') tableStats.instituteGraduates++;
            else if (edu === 'ثانوي') tableStats.highSchool++;
            else if (edu === 'إعدادي') tableStats.preparatory++;
            else if (edu === 'ابتدائي') tableStats.primary++;
            else if (edu === 'أمي') tableStats.illiterate++;
            if (prof.includes('طالب جامعة')) tableStats.universityStudents++;
            if (prof.includes('طالب معهد')) tableStats.instituteStudents++;
          });

          const rows = [
            { label: 'أطباء', value: tableStats.doctors },
            { label: 'طلاب طب', value: tableStats.medicalStudents },
            { label: 'مهندسين', value: tableStats.engineers },
            { label: 'طلاب هندسة', value: tableStats.engineeringStudents },
            { label: 'معلمين ومدرسين', value: tableStats.teachers },
            { label: 'محامين', value: tableStats.lawyers },
            { label: 'موظفين', value: tableStats.employees },
            { label: 'أعمال حرة وتجارة', value: tableStats.business },
            { label: 'عسكريين وأمن', value: tableStats.military },
            { label: 'حرفيين ومهنيين', value: tableStats.craftsmen },
            { label: 'إعلام وصحافة', value: tableStats.media },
            { label: 'تقنية معلومات وبرمجة', value: tableStats.tech },
            { label: 'فنانين ومبدعين', value: tableStats.artists },
            { label: 'متقاعدين', value: tableStats.retired },
            { label: 'جامعيين (خريجين)', value: tableStats.universityGraduates },
            { label: 'طلاب جامعة', value: tableStats.universityStudents },
            { label: 'خريجي معاهد', value: tableStats.instituteGraduates },
            { label: 'طلاب معاهد', value: tableStats.instituteStudents },
            { label: 'ثانوي', value: tableStats.highSchool },
            { label: 'إعدادي', value: tableStats.preparatory },
            { label: 'ابتدائي', value: tableStats.primary },
            { label: 'أمي (لا يقرأ ولا يكتب)', value: tableStats.illiterate },
          ];

          let rowY = y + 110;
          rCtx.font = 'bold 20px Amiri, serif';
          rCtx.fillStyle = '#4b5563';
          rCtx.fillText('الفئة الإحصائية', 1050, rowY - 10);
          rCtx.textAlign = 'left';
          rCtx.fillText('العدد', 150, rowY - 10);
          rCtx.textAlign = 'right';
          
          rCtx.strokeStyle = '#e5e7eb';
          rCtx.lineWidth = 1;
          rCtx.beginPath();
          rCtx.moveTo(100, rowY);
          rCtx.lineTo(1100, rowY);
          rCtx.stroke();

          rowY += 35;
          rows.forEach((row, i) => {
            if (i % 2 === 0) {
              rCtx.fillStyle = '#f9fafb';
              rCtx.fillRect(100, rowY - 25, 1000, 35);
            }
            rCtx.fillStyle = '#374151';
            rCtx.font = '18px Amiri, serif';
            rCtx.fillText(row.label, 1050, rowY);
            rCtx.textAlign = 'left';
            rCtx.font = 'bold 18px Amiri, serif';
            rCtx.fillText(row.value.toString(), 150, rowY);
            rCtx.textAlign = 'right';
            rowY += 35;
          });

          // Total Row
          rCtx.fillStyle = '#171717';
          rCtx.fillRect(100, rowY - 20, 1000, 50);
          rCtx.fillStyle = '#ffffff';
          rCtx.font = 'bold 22px Amiri, serif';
          rCtx.fillText('إجمالي الأفراد', 1050, rowY + 15);
          rCtx.textAlign = 'left';
          rCtx.fillText(entity.inds.length.toString(), 150, rowY + 15);
          rCtx.textAlign = 'right';

          y += 950;
        });

        // Footer
        rCtx.textAlign = 'center';
        rCtx.fillStyle = '#94a3b8';
        rCtx.font = 'italic 18px Amiri, serif';
        rCtx.fillText('تم إنشاء هذا التقرير بواسطة نظام إدارة شجرة العائلة التفاعلي', 600, reportCanvas.height - 50);

        const imgData = reportCanvas.toDataURL('image/png', 0.9);
        const pdf = new jsPDF({
          orientation: 'portrait',
          unit: 'mm',
          format: 'a4'
        });
        
        const pageWidth = pdf.internal.pageSize.getWidth();
        const imgWidth = pageWidth;
        const imgHeight = (reportCanvas.height * imgWidth) / reportCanvas.width;
        
        // Handle multi-page if needed
        let heightLeft = imgHeight;
        let position = 0;
        const pageHeight = pdf.internal.pageSize.getHeight();

        pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;

        while (heightLeft >= 0) {
          position = heightLeft - imgHeight;
          pdf.addPage();
          pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
          heightLeft -= pageHeight;
        }

        pdf.save(`تقرير_مفصل_${new Date().getTime()}.pdf`);
      }
    } catch (error) {
      console.error("Error generating PDF:", error);
      alert("حدث خطأ أثناء تحميل التقرير. يرجى المحاولة مرة أخرى.");
    } finally {
      setIsExporting(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const COLORS = ['#171717', '#404040', '#737373', '#a3a3a3', '#d4d4d4'];

  return (
    <div className="space-y-8" dir="rtl">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h2 className="text-3xl font-bold" style={{color:'var(--heritage-dark)',fontFamily:'Amiri,serif'}}>لوحة الإحصائيات</h2>
          <div style={{height:'2px',width:'120px',background:'linear-gradient(to left,transparent,var(--heritage-gold))',marginTop:'6px'}}/>
          <p className="mt-2 text-sm" style={{color:'var(--heritage-muted)'}}>نظرة عامة على بيانات شجرة العائلة والهيكل التنظيمي.</p>
        </div>

        <div className="flex items-center bg-neutral-100 p-1 rounded-2xl no-print">
          <button
            onClick={() => setViewMode('overview')}
            className={`px-6 py-2 rounded-xl text-sm font-bold transition-all ${
              viewMode === 'overview' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-700'
            }`}
          >
            نظرة عامة
          </button>
          <button
            onClick={() => setViewMode('detailed')}
            className={`px-6 py-2 rounded-xl text-sm font-bold transition-all ${
              viewMode === 'detailed' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-700'
            }`}
          >
            تقارير مفصلة
          </button>
        </div>

        <div className="flex flex-wrap gap-3 items-center no-print">
          <button
            onClick={() => exportStatsPDF()}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-xl text-sm font-bold hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100"
          >
            <Download size={18} />
            <span>تحميل التقرير (PDF)</span>
          </button>

          {/* Filters */}
          {viewMode === 'overview' && (
            <div className="flex flex-wrap gap-3">
              <select
                value={selectedTribeId}
                onChange={(e) => { setSelectedTribeId(e.target.value); setSelectedClanId(''); setSelectedBranchId(''); setSelectedFamilyId(''); }}
                className="px-4 py-2 bg-white border border-neutral-200 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-neutral-900"
              >
                <option value="">كل القبائل</option>
                {tribes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
              <select
                value={selectedClanId}
                disabled={!selectedTribeId}
                onChange={(e) => { setSelectedClanId(e.target.value); setSelectedBranchId(''); setSelectedFamilyId(''); }}
                className="px-4 py-2 bg-white border border-neutral-200 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-neutral-900 disabled:opacity-50"
              >
                <option value="">كل العشائر</option>
                {clans.filter(c => c.tribeId === selectedTribeId).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select
                value={selectedBranchId}
                disabled={!selectedClanId}
                onChange={(e) => { setSelectedBranchId(e.target.value); setSelectedFamilyId(''); }}
                className="px-4 py-2 bg-white border border-neutral-200 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-neutral-900 disabled:opacity-50"
              >
                <option value="">كل الأفخاذ</option>
                {branches.filter(b => b.clanId === selectedClanId).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <select
                value={selectedFamilyId}
                disabled={!selectedBranchId}
                onChange={(e) => { setSelectedFamilyId(e.target.value); setSelectedIndividualId(''); }}
                className="px-4 py-2 bg-white border border-neutral-200 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-neutral-900 disabled:opacity-50"
              >
                <option value="">كل العائلات</option>
                {families.filter(f => f.branchId === selectedBranchId).map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
              <select
                value={selectedIndividualId}
                disabled={!selectedFamilyId}
                onChange={(e) => setSelectedIndividualId(e.target.value)}
                className="px-4 py-2 bg-white border border-neutral-200 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-neutral-900 disabled:opacity-50"
              >
                <option value="">كل الأفراد</option>
                {individuals.filter(i => i.familyId === selectedFamilyId).map(i => <option key={i.id} value={i.id}>{i.fullName}</option>)}
              </select>
            </div>
          )}
        </div>
      </div>

      {viewMode === 'overview' ? (
        <div className="overview-report space-y-8">
          {/* Stats Grid */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            <StatCard icon={<Briefcase size={20} />} label="أطباء" value={stats.doctors} color="bg-blue-600" />
            <StatCard icon={<Briefcase size={20} />} label="طلاب طب" value={stats.medicalStudents} color="bg-blue-400" />
            <StatCard icon={<Briefcase size={20} />} label="مهندسين" value={stats.engineers} color="bg-indigo-600" />
            <StatCard icon={<Briefcase size={20} />} label="طلاب هندسة" value={stats.engineeringStudents} color="bg-indigo-400" />
            <StatCard icon={<GraduationCap size={20} />} label="جامعيين" value={stats.universityGraduates} color="bg-emerald-600" />
            <StatCard icon={<GraduationCap size={20} />} label="طلاب جامعة" value={stats.universityStudents} color="bg-emerald-400" />
            <StatCard icon={<GraduationCap size={20} />} label="خريجي معاهد" value={stats.instituteGraduates} color="bg-teal-600" />
            <StatCard icon={<GraduationCap size={20} />} label="طلاب معاهد" value={stats.instituteStudents} color="bg-teal-400" />
            <StatCard icon={<GraduationCap size={20} />} label="ثانوي" value={stats.highSchool} color="bg-amber-600" />
            <StatCard icon={<GraduationCap size={20} />} label="إعدادي" value={stats.preparatory} color="bg-amber-500" />
            <StatCard icon={<GraduationCap size={20} />} label="ابتدائي" value={stats.primary} color="bg-amber-400" />
            <StatCard icon={<GraduationCap size={20} />} label="أمي" value={stats.illiterate} color="bg-neutral-400" />
            <StatCard icon={<Users size={20} />} label="إجمالي الأفراد" value={stats.individuals} color="bg-neutral-900" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Gender Distribution */}
            <div className="heritage-card p-6 rounded-xl" style={{borderColor:'var(--heritage-border-soft)'}}>
              <div className="flex items-center gap-2 mb-6">
                <PieChartIcon size={20} style={{color:'var(--heritage-gold)'}} />
                <h3 className="font-bold" style={{color:'var(--heritage-dark)',fontFamily:'Amiri,serif'}}>توزيع الجنس</h3>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={[
                        { name: 'ذكور', value: stats.males },
                        { name: 'إناث', value: stats.females },
                      ]}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={5}
                      dataKey="value"
                    >
                      <Cell fill="#3d2b1f" />
                      <Cell fill="#b8860b" />
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Education Levels */}
            <div className="heritage-card p-6 rounded-xl" style={{borderColor:'var(--heritage-border-soft)'}}>
              <div className="flex items-center gap-2 mb-6">
                <GraduationCap size={20} style={{color:'var(--heritage-gold)'}} />
                <h3 className="font-bold" style={{color:'var(--heritage-dark)',fontFamily:'Amiri,serif'}}>المستويات التعليمية</h3>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={educationData}>
                    <XAxis dataKey="name" hide />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="value" fill="#8B6914" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Top Professions */}
            <div className="heritage-card p-6 rounded-xl lg:col-span-2" style={{borderColor:'var(--heritage-border-soft)'}}>
              <div className="flex items-center gap-2 mb-6">
                <Briefcase size={20} style={{color:'var(--heritage-gold)'}} />
                <h3 className="font-bold" style={{color:'var(--heritage-dark)',fontFamily:'Amiri,serif'}}>أبرز المهن</h3>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={professionData} layout="vertical">
                    <XAxis type="number" />
                    <YAxis dataKey="name" type="category" width={100} />
                    <Tooltip />
                    <Bar dataKey="value" fill="#8B6914" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Family Distribution Section */}
          {!selectedFamilyId && (
            <div className="heritage-card p-8 rounded-xl" style={{borderColor:'var(--heritage-border-soft)'}}>
              <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center"
                    style={{background:'var(--heritage-gold-deep)',color:'var(--heritage-gold-light)'}}>
                    <Users size={20} />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold" style={{color:'var(--heritage-dark)',fontFamily:'Amiri,serif'}}>
                      توزيع الإحصائيات حسب العائلات
                      {selectedBranchId ? ` لـ فخذ: ${branches.find(b => b.id === selectedBranchId)?.name}` :
                       selectedClanId ? ` لـ عشيرة: ${clans.find(c => c.id === selectedClanId)?.name}` :
                       selectedTribeId ? ` لـ قبيلة: ${tribes.find(t => t.id === selectedTribeId)?.name}` : 
                       ' (عام)'}
                    </h3>
                    <p className="text-sm mt-1" style={{color:'var(--heritage-muted)'}}>توزيع الكوادر والطلاب حسب كل عائلة في المستوى المحدد.</p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                {families.filter(f => {
                  if (selectedBranchId) return f.branchId === selectedBranchId;
                  if (selectedClanId) {
                    const brs = branches.filter(b => b.clanId === selectedClanId).map(b => b.id);
                    return brs.includes(f.branchId);
                  }
                  if (selectedTribeId) {
                    const cls = clans.filter(c => c.tribeId === selectedTribeId).map(c => c.id);
                    const brs = branches.filter(b => cls.includes(b.clanId)).map(b => b.id);
                    return brs.includes(f.branchId);
                  }
                  return true;
                }).map(fam => {
                  const famInds = individuals.filter(i => i.familyId === fam.id);
                  if (famInds.length === 0) return null;

                  const famDocs = famInds.filter(i => i.educationLevel === 'طبيب' || (i.profession || '').includes('طبيب')).length;
                  const famEngs = famInds.filter(i => i.educationLevel === 'مهندس' || (i.profession || '').includes('مهندس')).length;
                  const famUniv = famInds.filter(i => i.educationLevel === 'جامعي' || (i.profession || '').includes('جامعة')).length;

                  return (
                    <div key={fam.id} className="bg-neutral-50 p-5 rounded-2xl border border-neutral-100 hover:border-neutral-200 transition-all group">
                      <div className="flex items-center justify-between mb-4">
                        <h4 className="font-bold text-neutral-900 group-hover:text-indigo-600 transition-colors">عائلة {fam.name}</h4>
                        <span className="px-2 py-1 bg-neutral-200 text-neutral-600 rounded-lg text-xs font-bold">
                          {famInds.length} فرد
                        </span>
                      </div>
                      <div className="space-y-3">
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-neutral-500">أطباء</span>
                          <span className="font-bold text-blue-600">{famDocs}</span>
                        </div>
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-neutral-500">مهندسين</span>
                          <span className="font-bold text-indigo-600">{famEngs}</span>
                        </div>
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-neutral-500">جامعيين</span>
                          <span className="font-bold text-emerald-600">{famUniv}</span>
                        </div>
                        <div className="w-full bg-neutral-200 h-1.5 rounded-full mt-4 overflow-hidden">
                          <div 
                            className="bg-neutral-900 h-full rounded-full" 
                            style={{ width: `${Math.min(100, (famInds.length / stats.individuals) * 100 * 5)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Selection Interface */}
          <div className="bg-white p-6 rounded-3xl border border-neutral-200 shadow-sm flex flex-wrap items-center gap-4 no-print">
            <div className="flex-1 min-w-[150px]">
              <label className="text-xs font-bold text-neutral-400 block mb-2">اختر مستوى التقرير</label>
              <select
                value={reportLevel}
                onChange={(e) => { 
                  setReportLevel(e.target.value as any); 
                  setReportTribeId(''); setReportClanId(''); setReportBranchId(''); setReportFamilyId(''); setReportIndividualId('');
                }}
                className="w-full px-4 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-neutral-900"
              >
                <option value="tribe">القبيلة (عرض العشائر)</option>
                <option value="clan">العشيرة (عرض الأفخاذ)</option>
                <option value="branch">الفخذ (عرض العائلات)</option>
                <option value="family">العائلة (عرض الأفراد)</option>
                <option value="individual">الفرد</option>
              </select>
            </div>
            
            <div className="flex-1 min-w-[150px]">
              <label className="text-xs font-bold text-neutral-400 block mb-2">القبيلة</label>
              <select
                value={reportTribeId}
                onChange={(e) => { setReportTribeId(e.target.value); setReportClanId(''); setReportBranchId(''); setReportFamilyId(''); setReportIndividualId(''); }}
                className="w-full px-4 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-neutral-900"
              >
                <option value="">اختر القبيلة...</option>
                {tribes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>

            {(reportLevel === 'clan' || reportLevel === 'branch' || reportLevel === 'family' || reportLevel === 'individual') && (
              <div className="flex-1 min-w-[150px]">
                <label className="text-xs font-bold text-neutral-400 block mb-2">العشيرة</label>
                <select
                  value={reportClanId}
                  disabled={!reportTribeId}
                  onChange={(e) => { setReportClanId(e.target.value); setReportBranchId(''); setReportFamilyId(''); setReportIndividualId(''); }}
                  className="w-full px-4 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-neutral-900 disabled:opacity-50"
                >
                  <option value="">اختر العشيرة...</option>
                  {clans.filter(c => c.tribeId === reportTribeId).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
            )}

            {(reportLevel === 'branch' || reportLevel === 'family' || reportLevel === 'individual') && (
              <div className="flex-1 min-w-[150px]">
                <label className="text-xs font-bold text-neutral-400 block mb-2">الفخذ</label>
                <select
                  value={reportBranchId}
                  disabled={!reportClanId}
                  onChange={(e) => { setReportBranchId(e.target.value); setReportFamilyId(''); setReportIndividualId(''); }}
                  className="w-full px-4 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-neutral-900 disabled:opacity-50"
                >
                  <option value="">اختر الفخذ...</option>
                  {branches.filter(b => b.clanId === reportClanId).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </div>
            )}

            {(reportLevel === 'family' || reportLevel === 'individual') && (
              <div className="flex-1 min-w-[150px]">
                <label className="text-xs font-bold text-neutral-400 block mb-2">العائلة</label>
                <select
                  value={reportFamilyId}
                  disabled={!reportBranchId}
                  onChange={(e) => { setReportFamilyId(e.target.value); setReportIndividualId(''); }}
                  className="w-full px-4 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-neutral-900 disabled:opacity-50"
                >
                  <option value="">اختر العائلة...</option>
                  {families.filter(f => f.branchId === reportBranchId).map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </div>
            )}

            {reportLevel === 'individual' && (
              <div className="flex-1 min-w-[150px]">
                <label className="text-xs font-bold text-neutral-400 block mb-2">الفرد</label>
                <select
                  value={reportIndividualId}
                  disabled={!reportFamilyId}
                  onChange={(e) => setReportIndividualId(e.target.value)}
                  className="w-full px-4 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-neutral-900 disabled:opacity-50"
                >
                  <option value="">اختر الفرد...</option>
                  {individuals.filter(i => i.familyId === reportFamilyId).map(i => <option key={i.id} value={i.id}>{i.fullName}</option>)}
                </select>
              </div>
            )}

            <div className="flex items-end gap-2">
              <button
                onClick={exportDetailedPDF}
                disabled={isExporting || !currentReportEntityId}
                className={`flex items-center gap-2 px-6 py-2 rounded-xl font-bold transition-all ${
                  isExporting || !currentReportEntityId 
                  ? 'bg-neutral-200 text-neutral-400 cursor-not-allowed' 
                  : 'bg-neutral-900 text-white hover:bg-neutral-800 shadow-lg shadow-neutral-100'
                }`}
              >
                <Download size={18} className={isExporting ? 'animate-bounce' : ''} />
                {isExporting ? 'جاري التحميل...' : 'تحميل PDF'}
              </button>
              <button
                onClick={handlePrint}
                disabled={!currentReportEntityId}
                className={`flex items-center gap-2 px-6 py-2 rounded-xl font-bold transition-all ${
                  !currentReportEntityId 
                  ? 'bg-neutral-200 text-neutral-400 cursor-not-allowed' 
                  : 'bg-white border border-neutral-200 text-neutral-900 hover:bg-neutral-50 shadow-sm'
                }`}
              >
                <Printer size={18} />
                طباعة
              </button>
            </div>
          </div>

          {/* Resulting Tables */}
          {currentReportEntityId && (
            <div id="detailed-report-content" className="space-y-8 p-4">
              {/* Summary Section for Detailed View */}
              {reportLevel !== 'family' && reportLevel !== 'individual' && (
                <div className="bg-white p-8 rounded-3xl border border-neutral-200 shadow-sm">
                  <div className="flex items-center gap-3 mb-8">
                    <div className="w-10 h-10 bg-neutral-900 rounded-xl flex items-center justify-center text-white">
                      <Users size={20} />
                    </div>
                    <div>
                      <h3 className="text-xl font-bold text-neutral-900">
                        توزيع الإحصائيات حسب العائلات لـ: {
                          reportLevel === 'tribe' ? tribes.find(t => t.id === reportTribeId)?.name : 
                          reportLevel === 'clan' ? clans.find(c => c.id === reportClanId)?.name : 
                          branches.find(b => b.id === reportBranchId)?.name
                        }
                      </h3>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                    {families.filter(f => {
                      if (reportLevel === 'branch') return f.branchId === reportBranchId;
                      if (reportLevel === 'clan') {
                        const brs = branches.filter(b => b.clanId === reportClanId).map(b => b.id);
                        return brs.includes(f.branchId);
                      }
                      if (reportLevel === 'tribe') {
                        const cls = clans.filter(c => c.tribeId === reportTribeId).map(c => c.id);
                        const brs = branches.filter(b => cls.includes(b.clanId)).map(b => b.id);
                        return brs.includes(f.branchId);
                      }
                      return false;
                    }).map(fam => {
                      const famInds = individuals.filter(i => i.familyId === fam.id);
                      if (famInds.length === 0) return null;
                      const famDocs = famInds.filter(i => i.educationLevel === 'طبيب' || (i.profession || '').includes('طبيب')).length;
                      const famEngs = famInds.filter(i => i.educationLevel === 'مهندس' || (i.profession || '').includes('مهندس')).length;
                      const famUniv = famInds.filter(i => i.educationLevel === 'جامعي' || (i.profession || '').includes('جامعة')).length;
                      return (
                        <div key={fam.id} className="bg-neutral-50 p-5 rounded-2xl border border-neutral-100">
                          <div className="flex items-center justify-between mb-4">
                            <h4 className="font-bold text-neutral-900">عائلة {fam.name}</h4>
                            <span className="px-2 py-1 bg-neutral-200 text-neutral-600 rounded-lg text-xs font-bold">{famInds.length} فرد</span>
                          </div>
                          <div className="grid grid-cols-3 gap-2 text-center text-xs">
                            <div className="p-2 bg-white rounded-lg border border-neutral-100">
                              <div className="text-neutral-400 mb-1">أطباء</div>
                              <div className="font-bold text-blue-600">{famDocs}</div>
                            </div>
                            <div className="p-2 bg-white rounded-lg border border-neutral-100">
                              <div className="text-neutral-400 mb-1">مهندسين</div>
                              <div className="font-bold text-indigo-600">{famEngs}</div>
                            </div>
                            <div className="p-2 bg-white rounded-lg border border-neutral-100">
                              <div className="text-neutral-400 mb-1">جامعيين</div>
                              <div className="font-bold text-emerald-600">{famUniv}</div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
                {/* If Tribe selected, show Clans */}
                {reportLevel === 'tribe' && clans.filter(c => c.tribeId === reportTribeId).map(clan => (
                  <ReportTable 
                    key={clan.id} 
                    title={`عشيرة: ${clan.name} (قبيلة: ${tribes.find(t => t.id === reportTribeId)?.name})`} 
                    individuals={individuals.filter(i => i.clanId === clan.id)} 
                  />
                ))}
                {/* If Clan selected, show Branches */}
                {reportLevel === 'clan' && branches.filter(b => b.clanId === reportClanId).map(branch => (
                  <ReportTable 
                    key={branch.id} 
                    title={`فخذ: ${branch.name} (عشيرة: ${clans.find(c => c.id === reportClanId)?.name})`} 
                    individuals={individuals.filter(i => i.branchId === branch.id)} 
                  />
                ))}
                {/* If Branch selected, show Families */}
                {reportLevel === 'branch' && families.filter(f => f.branchId === reportBranchId).map(family => (
                  <ReportTable 
                    key={family.id} 
                    title={`عائلة: ${family.name} (فخذ: ${branches.find(b => b.id === reportBranchId)?.name})`} 
                    individuals={individuals.filter(i => i.familyId === family.id)} 
                  />
                ))}
                {/* If Family selected, show the family itself */}
                {reportLevel === 'family' && families.filter(f => f.id === reportFamilyId).map(family => (
                  <ReportTable 
                    key={family.id} 
                    title={`عائلة: ${family.name}`} 
                    individuals={individuals.filter(i => i.familyId === family.id)} 
                  />
                ))}

                {reportLevel === 'individual' && individuals.filter(i => i.id === reportIndividualId).map(ind => (
                  <ReportTable 
                    key={ind.id} 
                    title={`فرد: ${ind.fullName}`} 
                    individuals={[ind]} 
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface ReportTableProps {
  title: string;
  individuals: Individual[];
  key?: any;
}

function ReportTable({ title, individuals }: ReportTableProps) {
  const tableStats = {
    doctors: 0,
    medicalStudents: 0,
    engineers: 0,
    engineeringStudents: 0,
    universityGraduates: 0,
    universityStudents: 0,
    instituteGraduates: 0,
    instituteStudents: 0,
    highSchool: 0,
    preparatory: 0,
    primary: 0,
    illiterate: 0,
    teachers: 0,
    lawyers: 0,
    employees: 0,
    business: 0,
    military: 0,
    craftsmen: 0,
    media: 0,
    tech: 0,
    artists: 0,
    retired: 0,
  };

  individuals.forEach(ind => {
    const prof = (ind.profession || ind.notes || '').toLowerCase();
    const edu = ind.educationLevel;

    if (prof.includes('طبيب') || prof.includes('دكتور') || prof.includes('doctor')) {
      if (prof.includes('طالب') || prof.includes('student')) tableStats.medicalStudents++;
      else tableStats.doctors++;
    } else if (prof.includes('مهندس') || prof.includes('engineer')) {
      if (prof.includes('طالب') || prof.includes('student')) tableStats.engineeringStudents++;
      else tableStats.engineers++;
    }

    if (prof.includes('معلم') || prof.includes('مدرس') || prof.includes('teacher')) tableStats.teachers++;
    if (prof.includes('محامي') || prof.includes('lawyer')) tableStats.lawyers++;
    if (prof.includes('موظف') || prof.includes('employee')) tableStats.employees++;
    if (prof.includes('تجارة') || prof.includes('أعمال حرة') || prof.includes('business')) tableStats.business++;
    if (prof.includes('عسكري') || prof.includes('شرطة') || prof.includes('military')) tableStats.military++;
    if (prof.includes('حرفي') || prof.includes('مهني') || prof.includes('craft')) tableStats.craftsmen++;
    if (prof.includes('إعلام') || prof.includes('صحافة') || prof.includes('media')) tableStats.media++;
    if (prof.includes('برمجة') || prof.includes('تقنية') || prof.includes('tech') || prof.includes('it')) tableStats.tech++;
    if (prof.includes('فنان') || prof.includes('رسم') || prof.includes('مبدع') || prof.includes('artist')) tableStats.artists++;
    if (prof.includes('متقاعد') || prof.includes('retired')) tableStats.retired++;

    if (edu === 'طبيب') tableStats.doctors++;
    else if (edu === 'مهندس') tableStats.engineers++;
    else if (edu === 'جامعي') tableStats.universityGraduates++;
    else if (edu === 'معهد') tableStats.instituteGraduates++;
    else if (edu === 'ثانوي') tableStats.highSchool++;
    else if (edu === 'إعدادي') tableStats.preparatory++;
    else if (edu === 'ابتدائي') tableStats.primary++;
    else if (edu === 'أمي') tableStats.illiterate++;

    if (prof.includes('طالب جامعة') || prof.includes('university student')) tableStats.universityStudents++;
    if (prof.includes('طالب معهد') || prof.includes('institute student')) tableStats.instituteStudents++;
  });

  const rows = [
    { label: 'أطباء', value: tableStats.doctors },
    { label: 'طلاب طب', value: tableStats.medicalStudents },
    { label: 'مهندسين', value: tableStats.engineers },
    { label: 'طلاب هندسة', value: tableStats.engineeringStudents },
    { label: 'معلمين ومدرسين', value: tableStats.teachers },
    { label: 'محامين', value: tableStats.lawyers },
    { label: 'موظفين', value: tableStats.employees },
    { label: 'أعمال حرة وتجارة', value: tableStats.business },
    { label: 'عسكريين وأمن', value: tableStats.military },
    { label: 'حرفيين ومهنيين', value: tableStats.craftsmen },
    { label: 'إعلام وصحافة', value: tableStats.media },
    { label: 'تقنية معلومات وبرمجة', value: tableStats.tech },
    { label: 'فنانين ومبدعين', value: tableStats.artists },
    { label: 'متقاعدين', value: tableStats.retired },
    { label: 'جامعيين (خريجين)', value: tableStats.universityGraduates },
    { label: 'طلاب جامعة', value: tableStats.universityStudents },
    { label: 'خريجي معاهد', value: tableStats.instituteGraduates },
    { label: 'طلاب معاهد', value: tableStats.instituteStudents },
    { label: 'ثانوي', value: tableStats.highSchool },
    { label: 'إعدادي', value: tableStats.preparatory },
    { label: 'ابتدائي', value: tableStats.primary },
    { label: 'أمي (لا يقرأ ولا يكتب)', value: tableStats.illiterate },
  ];

  return (
    <div className="bg-white rounded-3xl border border-neutral-200 shadow-sm overflow-hidden">
      <div className="bg-neutral-900 px-6 py-4">
        <h3 className="text-white font-bold text-lg">جدول تفصيلي لـ: {title}</h3>
      </div>
      <table className="w-full text-right border-collapse">
        <thead>
          <tr className="bg-neutral-50 border-b border-neutral-200">
            <th className="px-6 py-3 text-sm font-bold text-neutral-600">الفئة الإحصائية</th>
            <th className="px-6 py-3 text-sm font-bold text-neutral-600">العدد (المدخلات)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-neutral-100 hover:bg-neutral-50 transition-colors">
              <td className="px-6 py-3 text-sm font-medium text-neutral-700">{row.label}</td>
              <td className="px-6 py-3 text-sm font-bold text-neutral-900">{row.value}</td>
            </tr>
          ))}
          <tr className="bg-neutral-900 text-white font-bold">
            <td className="px-6 py-4">إجمالي الأفراد</td>
            <td className="px-6 py-4 text-xl">{individuals.length}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function StatCard({ icon, label, value, color }: any) {
  return (
    <motion.div
      whileHover={{ y: -3 }}
      className="heritage-card heritage-pattern-bg p-5 rounded-xl"
      style={{borderColor:'var(--heritage-border-soft)'}}
    >
      <div className="flex items-center gap-3 mb-3">
        <div className="w-9 h-9 rounded-lg flex items-center justify-center"
          style={{background:'var(--heritage-gold-deep)',color:'var(--heritage-gold-light)'}}>
          {icon}
        </div>
        <p className="text-sm font-medium" style={{color:'var(--heritage-muted)',fontFamily:'Amiri,serif'}}>{label}</p>
      </div>
      <p className="text-3xl font-bold" style={{color:'var(--heritage-dark)',fontFamily:'Amiri,serif'}}>{value}</p>
      <div style={{height:'2px',background:'linear-gradient(to left,transparent,var(--heritage-gold-pale),transparent)',marginTop:'10px'}}/>
    </motion.div>
  );
}
