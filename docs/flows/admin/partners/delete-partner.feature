@flow:ADM-PARTNER-DELETE @role:admin @ui-verified
Feature: Delete a landing partner
  As a Super Admin I want to remove a partner from the landing page so that only current partners are shown.

  Background:
    Given I am signed in as a Super Admin and I open the "Landing Page" tab of the Admin console

  Scenario: Admin deletes a partner
    When I choose "Delete partner" on a partner
    Then I am warned that it will be removed " from the landing rails? This also removes its uploaded logo."
    When I confirm
    Then I see "Deleting…" while it saves
    And I see "Partner deleted."
    And the partner is gone from the landing page

  Scenario: Deleting fails
    Given the partner cannot be deleted
    Then I see "Could not delete partner."
    And the partner stays in its rail
