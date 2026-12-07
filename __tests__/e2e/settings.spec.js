import { TEST_PASSWORD } from '../../lib/constants';

before(() => {
    cy.register({ email: 'contact+2@ethibox.fr', password: TEST_PASSWORD });
});

beforeEach(() => {
    cy.login({ email: 'contact+2@ethibox.fr', password: TEST_PASSWORD });
    cy.visit('/settings');
});

it('Should edit settings', () => {
    cy.get('input[name="firstName"]').clear().type('John');
    cy.get('input[name="lastName"]').clear().type('Doe');
    cy.contains('button', 'Save').click();

    cy.get('[data-test=notification]').should('contain', 'Settings saved');
});

it('Should change language', () => {
    cy.get('select[name="language"]').select('fr');
    cy.contains('button', 'Save').click();

    cy.get('[data-test=notification]', { timeout: 10000 }).should('contain', 'Paramètres enregistrés');
    cy.url().should('include', '/fr/');
});

it('Should show referral link', () => {
    cy.get('input[name="referral"]').invoke('val').should('match', /\/register\?ref=\d+$/);
});

it('Should delete account', () => {
    cy.contains('button', 'Delete my account').click();

    cy.get('[role="dialog"]').within(() => {
        cy.contains('button', 'Delete my account').should('be.visible');
        cy.contains('button', 'Delete my account').should('be.disabled');
        cy.get('[data-test="uninstall-feedback"]').select('unused');
        cy.contains('button', 'Delete my account').click();
    });

    cy.url().should('include', '/logout');
});
