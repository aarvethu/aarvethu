@flow:ADM-GUIDE-ROUTING-ADD @role:admin @ui-verified
Feature: Add a guide routing rule
  As a Super Admin I want to add a routing rule so that leads in a state or for a college go to a chosen guide first.

  Background:
    Given I am signed in as a Super Admin and I open the "Routing Rules" tab of the Admin console

  Scenario: Admin adds a routing rule
    Then I see "Routing Rules"
    When I fill "State" or choose "Any college", add the "Guide email", and choose "Add rule"
    Then the new rule appears in the list

  Scenario: Guide email is missing or unknown
    When I choose "Add rule" without a valid guide email
    Then the rule is not added
    And I see what is missing

  Scenario: No rules yet
    Then I see "No routing rules" and "Every lead is broadcast to all guides."
