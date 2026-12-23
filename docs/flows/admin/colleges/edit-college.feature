@flow:ADM-COLLEGE-EDIT @role:admin @ui-verified
Feature: Edit a college's full profile
  As a Super Admin I want to edit a college profile so that I can correct its details.

  Background:
    Given I am signed in as a Super Admin and I open the "College Management" tab of the Admin console

  Scenario: Admin opens the editor
    When I choose "Edit profile" on a college
    Then I see "College profile" with "Edit the profile exactly as the college sees it."
    And I see the same cards the college sees

  Scenario: Admin saves changes
    When I change a field and save it
    Then the change is saved
    And "← Back to colleges" returns me to the list

  Scenario: Saving fails
    Given the change cannot be saved
    Then I see the reason in a message
    And the old value stays
