@flow:ADM-ANALYTICS-VIEW @role:admin @ui-verified
Feature: View admin analytics
  As a Super Admin I want to see the admin analytics so that I know how verification, review reports and tickets are going.

  Background:
    Given I am signed in as a Super Admin and I open the "Analytics" tab of the Admin console

  Scenario: Admin sees the analytics cards
    Then I see "Analytics"
    And I see "Verification rate" as a percentage
    And I see "Review reports" and "Open support tickets" counts

  Scenario: Values update with activity
    Given a new support ticket is raised
    When I reload the Analytics tab
    Then the "Open support tickets" count includes it
