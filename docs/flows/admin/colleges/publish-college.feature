@flow:ADM-COLLEGE-PUBLISH @role:admin @ui-verified
Feature: Publish or unpublish a college profile
  As a Super Admin I want to publish or unpublish a college so that students only see approved listings.

  Background:
    Given I am signed in as a Super Admin and I open the "College Management" tab of the Admin console

  Scenario: Admin publishes a college
    When I choose the publish action on an "Unpublished" college
    Then the college becomes "Published" and visible to students

  Scenario: Admin unpublishes a college
    When I choose the unpublish action on a "Published" college
    Then the college becomes "Unpublished" and hidden from students

  Scenario: Support user tries to publish
    Given I am support staff and not a Super Admin
    Then I see "Only a Super Admin can publish or unpublish" with "Publish: Admin only"
