@flow:ADM-OVERVIEW-VIEW @role:admin @ui-verified
Feature: View admin overview metrics
  As a Super Admin I want the platform overview so that I can see activity at a glance.

  Background:
    Given I am signed in as a Super Admin and I open the "Overview" tab of the Admin console

  Scenario: Admin sees the overview
    Then I see the overview summary cards
    And I see counts of students, guides, colleges and open items
    And I see the recent activity and queues that need attention

  Scenario: Nothing needs attention
    Then the open queues show zero or an empty message
    And no error is shown

  Scenario: Visitor who is not an admin
    Given I am signed out
    When I open the Admin console
    Then I am asked to sign in as a Super Admin
