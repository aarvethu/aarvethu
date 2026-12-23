@flow:ADM-COURSE-STATE @role:admin @ui-verified
Feature: Publish or retire a catalog course
  As a Super Admin I want to retire a course or make it active again so that only current courses are offered.

  Background:
    Given I am signed in as a Super Admin and I open the "Course Catalog" tab of the Admin console

  Scenario: Admin retires a course
    When I untick "Active" on a course and save
    Then the course shows as "Retired"

  Scenario: Admin makes a retired course active again
    Given a course is "Retired"
    When I tick "Active" and save
    Then the course shows as "Active"

  Scenario: Admin filters retired courses
    When I choose the "Retired" filter
    Then only retired courses are listed

  Scenario: Admin deletes an unused course
    When I choose "Delete" on a course no college offers
    Then the course is removed
    And I see "Course deleted."

  Scenario: Deleting a course in use fails
    Given colleges still offer the course
    Then I see "Could not delete the course."
    And the course stays in the list
