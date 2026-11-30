import { ROLES } from '../../constants/roles';
import { MSG_ONLY_DIRECTOR, MSG_ONLY_SUPERADMIN, MSG_OWN_ACCESS, canManageUser, roleChangeBlock } from './role-rules';

const superadmin = { id: 's0', role: ROLES.SUPERADMIN };
const director = { id: 'd1', role: ROLES.DIRECTOR };
const admin = { id: 'a1', role: ROLES.ADMIN };

describe('roleChangeBlock', () => {
  it('vendedores e instaladores no gestionan personal', () => {
    expect(roleChangeBlock({ id: 's', role: ROLES.SELLER }, { id: 'x', role: ROLES.INSTALLER }, ROLES.SELLER)).toBe('Acceso denegado');
    expect(roleChangeBlock({ id: 'i', role: ROLES.INSTALLER }, { id: null, role: null }, ROLES.SELLER)).toBe('Acceso denegado');
  });

  it('un admin no crea directores ni superadmin ni toca a uno', () => {
    expect(roleChangeBlock(admin, { id: 'x', role: ROLES.SELLER }, ROLES.DIRECTOR)).toBe(MSG_ONLY_DIRECTOR);
    expect(roleChangeBlock(admin, { id: 'd2', role: ROLES.DIRECTOR }, ROLES.ADMIN)).toBe(MSG_ONLY_DIRECTOR);
    expect(roleChangeBlock(admin, { id: null, role: null }, ROLES.SUPERADMIN)).toBe(MSG_ONLY_SUPERADMIN);
  });

  it('un admin sí gestiona admins, vendedores e instaladores', () => {
    expect(roleChangeBlock(admin, { id: 'x', role: ROLES.SELLER }, ROLES.ADMIN)).toBeNull();
    expect(roleChangeBlock(admin, { id: null, role: null }, ROLES.INSTALLER)).toBeNull();
  });

  it('un director gestiona directores pero nunca al superadmin', () => {
    expect(roleChangeBlock(director, { id: 'x', role: ROLES.SELLER }, ROLES.DIRECTOR)).toBeNull();
    expect(roleChangeBlock(director, { id: 'd2', role: ROLES.DIRECTOR }, ROLES.ADMIN)).toBeNull();
    expect(roleChangeBlock(director, { id: 's0', role: ROLES.SUPERADMIN }, ROLES.ADMIN)).toBe(MSG_ONLY_SUPERADMIN);
    expect(roleChangeBlock(director, { id: 'x', role: ROLES.SELLER }, ROLES.SUPERADMIN)).toBe(MSG_ONLY_SUPERADMIN);
  });

  it('el superadmin gestiona a todos', () => {
    for (const role of Object.values(ROLES)) {
      expect(roleChangeBlock(superadmin, { id: 'x', role: ROLES.SELLER }, role)).toBeNull();
      expect(roleChangeBlock(superadmin, { id: 'y', role }, ROLES.SELLER)).toBeNull();
    }
  });

  it('nadie cambia su propio rol', () => {
    expect(roleChangeBlock(director, { id: 'd1', role: ROLES.DIRECTOR }, ROLES.ADMIN)).toBe(MSG_OWN_ACCESS);
    expect(roleChangeBlock(admin, { id: 'a1', role: ROLES.ADMIN }, ROLES.SELLER)).toBe(MSG_OWN_ACCESS);
    expect(roleChangeBlock(superadmin, { id: 's0', role: ROLES.SUPERADMIN }, ROLES.DIRECTOR)).toBe(MSG_OWN_ACCESS);
    expect(roleChangeBlock(admin, { id: 'a1', role: ROLES.ADMIN }, ROLES.ADMIN)).toBeNull();
  });

  it('crear un usuario nuevo (sin id) con rol de vendedor pasa', () => {
    expect(roleChangeBlock(admin, { id: null, role: null }, ROLES.SELLER)).toBeNull();
  });
});

describe('canManageUser', () => {
  it('cada rol gestiona solo a los de su alcance', () => {
    expect(canManageUser(ROLES.ADMIN, ROLES.DIRECTOR)).toBe(false);
    expect(canManageUser(ROLES.ADMIN, ROLES.SELLER)).toBe(true);
    expect(canManageUser(ROLES.DIRECTOR, ROLES.DIRECTOR)).toBe(true);
    expect(canManageUser(ROLES.DIRECTOR, ROLES.SUPERADMIN)).toBe(false);
    expect(canManageUser(ROLES.SUPERADMIN, ROLES.SUPERADMIN)).toBe(true);
    expect(canManageUser(ROLES.SELLER, ROLES.INSTALLER)).toBe(false);
  });
});
