@flow:ADM-COLLEGE-SUSPEND @role:admin @ui-verified
Feature: Suspend a college
  As a Super Admin I want to suspend a college so that it is taken down while an issue is reviewed.

  Background:
    Given I am signed in as a Super Admin and I open the "College Management" tab of the Admin console

  Scenario: Admin suspends a college
    When I choose "Suspend" on a college
    Then I see "Suspend college"
    When I write the reason and confirm
    Then the college is suspended and hidden from listing

  Scenario: No note is written
    When I confirm without a note
    Then the college is not suspended

  Scenario: Suspending fails
    Given the suspension cannot be saved
    Then I see the reason in a message
    And the college keeps its previous state
