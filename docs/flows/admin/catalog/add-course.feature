@flow:ADM-COURSE-CREATE @role:admin @ui-verified
Feature: Add a course to the catalog
  As a Super Admin I want to add a course to the catalogue so that colleges can offer it.

  Background:
    Given I am signed in as a Super Admin and I open the "Course Catalog" tab of the Admin console

  Scenario: Admin sees the catalogue
    Then I see the "Course Catalog" list with "Course", "Branch", "Shortform", "Level", "Duration" and "Status"
    And I can search in "Search course catalogue" and filter by "All", "Active" or "Retired"
    And I see "No courses in the catalogue yet" when it is empty

  Scenario: Admin adds a course
    When I choose "Add course"
    Then I fill "Course level", "Course", "Branch / course", "Shortform" and "Duration"
    When I choose "Add course" to save
    Then the course is listed as "Active"

  Scenario: The course already exists
    When I enter a course and branch that already exist
    Then I see the existing course and can choose "Edit existing instead"

  Scenario: Saving fails
    Given the course cannot be saved
    Then I see "Could not save the course."
    And my form values stay filled
