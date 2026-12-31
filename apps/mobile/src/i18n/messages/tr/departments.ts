import type { Messages } from '../en';

const departments: Messages['departments'] = {
    picker: {
        label: 'Departman',
        all: 'Tüm departmanlarım',
    },
    inbox: {
        take: 'Al',
        taken: 'Konuşma artık sizde.',
        routing: 'Yönlendiriliyor…',
        readOnly: 'Salt okunur',
    },
    status: {
        teamHint:
            'Meslektaşlarınız görür. Geri döndüğünüzde kendiliğinden müsait olursunuz; seçtiğiniz mola ve meşgul kalır.',
        title: 'Durumum',
        available: 'Müsait',
        busy: 'Meşgul',
        break: 'Molada',
        offline: 'Çevrim dışı',
        breakFor: '{minutes} dk mola',
        backAt: '{time} gibi dönecek',
        saved: 'Durum güncellendi.',
    },
    transfer: {
        title: 'Aktar',
        action: 'Departmana aktar',
        department: 'Departman',
        person: 'Kişi',
        anyone: 'Departmandan herhangi biri',
        note: 'Departmana not',
        submit: 'Aktar',
        done: '{name} departmanına aktarıldı.',
        errors: {
            sameDepartment: 'Konuşma zaten bu departmanda.',
            departmentArchived: 'Departman arşivlenmiş.',
            departmentNotFound: 'Departman bulunamadı.',
            assigneeNotMember: 'Kişi o departmanın üyesi değil.',
            notActive: 'Departmanlar eklentisi etkin değil.',
            conflict: 'Konuşmayı başka biri değiştirdi; yeniden deneyin.',
            generic: 'Aktarım başarısız oldu.',
        },
    },
};

export default departments;
