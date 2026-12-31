import type { Messages } from '../en';

const departments: Messages['departments'] = {
    picker: {
        label: 'Departamento',
        all: 'Todos mis departamentos',
    },
    inbox: {
        take: 'Tomar',
        taken: 'La conversación es tuya.',
        routing: 'Asignando…',
        readOnly: 'Solo lectura',
    },
    status: {
        teamHint:
            'Lo ven sus colegas. Al volver, está disponible de nuevo; la pausa u «Ocupado» que eligió se mantiene.',
        title: 'Mi estado',
        available: 'Disponible',
        busy: 'Ocupado',
        break: 'En pausa',
        offline: 'Desconectado',
        breakFor: 'En pausa {minutes} min',
        backAt: 'Vuelve a las {time}',
        saved: 'Estado actualizado.',
    },
    transfer: {
        title: 'Transferir',
        action: 'Transferir a un departamento',
        department: 'Departamento',
        person: 'Persona',
        anyone: 'Cualquiera del departamento',
        note: 'Nota para el departamento',
        submit: 'Transferir',
        done: 'Transferida a {name}.',
        errors: {
            sameDepartment: 'La conversación ya está en este departamento.',
            departmentArchived: 'El departamento está archivado.',
            departmentNotFound: 'No se encontró el departamento.',
            assigneeNotMember: 'La persona no es miembro de ese departamento.',
            notActive: 'La extensión Departamentos no está activa.',
            conflict:
                'Otra persona cambió la conversación; inténtalo de nuevo.',
            generic: 'La transferencia falló.',
        },
    },
};

export default departments;
