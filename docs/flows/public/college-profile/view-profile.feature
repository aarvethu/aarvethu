@flow:PUB-COL-PROFILE-VIEW @role:public @ui-verified
Feature: View a college profile
  As a visitor I want to read a college profile so that I can understand its courses, fees and outcomes.

  Background:
    Given I am signed out and I open a college profile from the search results

  Scenario: Visitor sees the public profile
    When the profile loads
    Then I see the college name, location and its "Verified partner" or "AARVETHU Information Listing" label
    And I see its "AARVETHU Score", "Rating", "Courses", "Starting tuition", "Admission", "Examination" and "Total" figures where published
    And I see the "Save" and "Compare" buttons
    And I see the actions "Get Free Guidance" and, for a verified partner, "Apply now"
    And I see the tabs "Overview", "Courses", "Admissions", "Fees", "Placements", "Campus & Facilities", "Reviews", "Scholarships" and "Gallery"

  Scenario: College has not published some content
    Given the college has not published a description, courses, fees or gallery
    Then I see "The college has not published a description yet."
    And I see "No courses published yet."
    And I see "Fee details have not been published."
    And I see "Campus photographs have not been published."

  Scenario: Profile is not published or missing
    Given the profile is not available
    When I open its link
    Then I see "College not found"
    And I see "This college does not exist or is not verified."
    And I see "Back to search"

  Scenario: Signed-in student sees the full profile
    Given I am signed in as a student
    When I open the same college profile
    Then I also see the "Student Guides" tab and the dashboard layout
    And my saved and compared state is shown on the buttons
