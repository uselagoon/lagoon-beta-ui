import DeploymentsRepository from 'cypress/support/repositories/deployments/DeploymentsRepository';

const deployments = new DeploymentsRepository();

const deepLink = '/projects/lagoon-demo/lagoon-demo-main/deployments?results=25';

describe('Session expiry', () => {
  beforeEach(() => {
    cy.login(Cypress.env('user_owner'), Cypress.env('user_owner'));
  });

  // the last test signs the Keycloak session out, so later specs must not reuse it
  after(() => {
    Cypress.session.clearAllSavedSessions();
  });

  it('Keeps the current page when a 401 in the browser sends the user to log in', () => {
    cy.visit(`${Cypress.env('url')}${deepLink}`);

    // the API answers 401 when the Keycloak session has ended but the UI session cookie has not
    cy.intercept('POST', Cypress.env('api'), req => {
      if (req.body?.operationName === 'deployEnvironmentLatest') {
        req.reply({ statusCode: 401, body: {} });
      }
    }).as('expiredSession');

    // stub the login route so the test checks where it was sent without logging out
    cy.intercept('GET', '/api/login*', { statusCode: 200, body: 'login' }).as('login');

    deployments.getDeployBtn().click();
    cy.wait('@expiredSession');

    cy.wait('@login').then(({ request }) => {
      expect(new URL(request.url).searchParams.get('callbackUrl')).to.equal(deepLink);
    });
  });

  it('Keeps the page being loaded when a 401 on the server sends the user to log in', () => {
    // log out of Keycloak only: the UI session cookie and its access token stay valid
    cy.visit(`${Cypress.env('keycloak')}/realms/lagoon/protocol/openid-connect/logout`);
    cy.get('#kc-logout').click();

    cy.intercept('GET', '/api/login*', { statusCode: 200, headers: { 'content-type': 'text/html' }, body: 'login' });

    // a fresh page load renders on the server, where the API's 401 is handled
    cy.visit(`${Cypress.env('url')}${deepLink}`);

    cy.location('pathname').should('equal', '/api/login');
    cy.location('search').then(search => {
      expect(new URLSearchParams(search).get('callbackUrl')).to.equal(deepLink);
    });
  });
});
