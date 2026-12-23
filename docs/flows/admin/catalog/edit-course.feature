@flow:ADM-COURSE-EDIT @role:admin @ui-verified
Feature: Edit a catalog course
  As a Super Admin I want to edit a course so that its name, shortform or duration stays correct.

  Background:
    Given I am signed in as a Super Admin and I open the "Course Catalog" tab of the Admin console

  Scenario: Admin edits a course
    When I choose "Edit" on a course
    Then I see its details filled in the form
    When I change a detail and choose "Save changes"
    Then the list shows the updated course

  Scenario: Admin cancels
    When I choose "Cancel"
    Then the form closes without saving

  Scenario: Saving fails
    Given the change cannot be saved
    Then I see "Could not save the course."
    And the course stays as it was
