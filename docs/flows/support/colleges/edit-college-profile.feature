@flow:SUP-COL-EDIT @role:support @ui-verified
Feature: Edit a college profile on its behalf
  As a support user I want to edit a college profile so that I can fix details a college struggles to change.

  Background:
    Given I am signed in as a support user and I open the "College Management" tab of the support console

  Scenario: Support user opens the college profile editor
    When I choose "Edit profile" on a college
    Then I see "College profile" with "Edit the profile exactly as the college sees it."
    And I see the same editable cards the college sees

  Scenario: Support user saves a change
    When I change a field and save it
    Then the change is saved for the college
    And "← Back to colleges" returns me to the list

  Scenario: Support user cannot publish or unpublish
    Then I see "Only a Super Admin can publish or unpublish" with "Publish: Admin only"
    And publishing stays unavailable to me
