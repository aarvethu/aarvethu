@flow:ADM-GUIDE-ROUTING-OFF @role:admin @ui-verified
Feature: Deactivate a guide routing rule
  As a Super Admin I want to deactivate a routing rule so that leads are no longer sent by it.

  Background:
    Given I am signed in as a Super Admin and I open the "Routing Rules" tab of the Admin console

  Scenario: Admin deactivates a rule
    When I choose "Deactivate" on a rule
    Then the rule stops routing new leads

  Scenario: Rule is already inactive
    Then "Deactivate" is not offered

  Scenario: Deactivating fails
    Given the change cannot be saved
    Then I see the reason in a message
    And the rule stays active
